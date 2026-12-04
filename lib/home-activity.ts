import { createHash } from "node:crypto"
import { displayName } from "@/lib/comments"
import { getSql } from "@/lib/db"
import { clientAddress } from "@/lib/rate-limit"
import { isReaction, type Reaction } from "@/lib/reactions"
import { mapSticker, stickerStatsColumns } from "@/lib/stickers"
import type { Sticker } from "@/lib/types"

/**
 * O que a home logada mostra sobre o que outras pessoas fizeram com as figurinhas da conta: quem ouviu, reagiu,
 * comentou ou pediu no WhatsApp. Só conta o que outras pessoas fizeram, nunca a própria conta.
 *
 * Nomes: só de quem reagiu ou comentou, que são gestos públicos (o comentário já mostra o nome no feed). Quem só
 * assistiu até o fim ou pediu ao bot entra no total, sem nome. O WhatsApp não conta quando uma figurinha toca, então
 * "ouviu" é assistir até o fim no site (sticker_views.completed).
 */

function db() {
  const sql = getSql()
  if (!sql) throw new Error("O banco ainda não está configurado.")
  return sql
}

export type SpotlightEvent =
  | { kind: "reaction"; name: string; reaction: Reaction; at: string }
  | { kind: "comment"; name: string; at: string }
  | { kind: "sends"; count: number; at: string }
  | { kind: "views"; count: number; at: string }

export type Spotlight = {
  sticker: Sticker
  /** Pessoas diferentes que ouviram, reagiram, comentaram ou pediram no WhatsApp. */
  people: number
  /** Nomes de quem reagiu ou comentou, do mais recente ao mais antigo (até 3). */
  names: string[]
  /** Do mais recente ao mais antigo. */
  events: SpotlightEvent[]
}

const MAX_EVENTS = 4

function iso(value: string | Date | null | undefined) {
  if (!value) return new Date(0).toISOString()
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? new Date(0).toISOString() : date.toISOString()
}

/**
 * A figurinha do cartão "Sua figurinha": a que teve movimento de outras pessoas mais recente (últimos 7 dias) ou,
 * sem movimento, a mais nova. Null quando a conta ainda não tem figurinha no ar.
 */
export async function stickerSpotlight(userId: string): Promise<Spotlight | null> {
  const sql = db()
  const picked = (await sql`
    SELECT s.id, s.title, s."thumbnailUrl", s."videoUrl", s."whatsappUrl", s."sealedUrl", s.duration, s."createdAt",
      s.category, s."isPrivate", s."hiddenAt",
      ${stickerStatsColumns(sql, sql`s.id`, userId)},
      GREATEST(
        (SELECT max(ss."createdAt") FROM sticker_sends ss
         WHERE ss."stickerId" = s.id AND ss."userId" IS DISTINCT FROM ${userId} AND ss."createdAt" > now() - interval '7 days'),
        (SELECT max(r."createdAt") FROM sticker_reactions r
         WHERE r."stickerId" = s.id AND r."userId" <> ${userId} AND r."createdAt" > now() - interval '7 days'),
        (SELECT max(c."createdAt") FROM sticker_comments c
         WHERE c."stickerId" = s.id AND c."userId" <> ${userId} AND c."hiddenAt" IS NULL AND c."createdAt" > now() - interval '7 days'),
        (SELECT max(v."seenAt") FROM sticker_views v
         WHERE v."stickerId" = s.id AND v."userId" <> ${userId} AND v.completed AND v."seenAt" > now() - interval '7 days')
      ) AS "activeAt"
    FROM stickers s
    WHERE s."userId" = ${userId} AND s."hiddenAt" IS NULL
    ORDER BY "activeAt" DESC NULLS LAST, s."createdAt" DESC, s.id
    LIMIT 1
  `) as Parameters<typeof mapSticker>[0][]
  const row = picked[0]
  if (!row) return null
  const sticker = { ...mapSticker(row), isMine: true }

  const [reactions, comments, sends, views, people] = await Promise.all([
    sql`
      SELECT u.name, r.reaction, r."createdAt" FROM sticker_reactions r JOIN "user" u ON u.id = r."userId"
      WHERE r."stickerId" = ${sticker.id} AND r."userId" <> ${userId}
      ORDER BY r."createdAt" DESC LIMIT ${MAX_EVENTS}
    ` as unknown as Promise<{ name: string | null; reaction: string; createdAt: string | Date }[]>,
    sql`
      SELECT u.name, c."createdAt" FROM sticker_comments c JOIN "user" u ON u.id = c."userId"
      WHERE c."stickerId" = ${sticker.id} AND c."userId" <> ${userId} AND c."hiddenAt" IS NULL
      ORDER BY c."createdAt" DESC LIMIT ${MAX_EVENTS}
    ` as unknown as Promise<{ name: string | null; createdAt: string | Date }[]>,
    sql`
      SELECT count(DISTINCT coalesce('u:' || "userId", 'h:' || "requesterHash"))::int AS n, max("createdAt") AS at
      FROM sticker_sends WHERE "stickerId" = ${sticker.id} AND "userId" IS DISTINCT FROM ${userId}
    ` as unknown as Promise<{ n: number; at: string | Date | null }[]>,
    sql`
      SELECT count(*)::int AS n, max("seenAt") AS at FROM sticker_views
      WHERE "stickerId" = ${sticker.id} AND "userId" <> ${userId} AND completed
    ` as unknown as Promise<{ n: number; at: string | Date | null }[]>,
    sql`
      SELECT count(DISTINCT who)::int AS n FROM (
        SELECT 'u:' || "userId" AS who FROM sticker_reactions WHERE "stickerId" = ${sticker.id} AND "userId" <> ${userId}
        UNION SELECT 'u:' || "userId" FROM sticker_comments
          WHERE "stickerId" = ${sticker.id} AND "userId" <> ${userId} AND "hiddenAt" IS NULL
        UNION SELECT 'u:' || "userId" FROM sticker_views WHERE "stickerId" = ${sticker.id} AND "userId" <> ${userId} AND completed
        UNION SELECT coalesce('u:' || "userId", 'h:' || "requesterHash") FROM sticker_sends
          WHERE "stickerId" = ${sticker.id} AND "userId" IS DISTINCT FROM ${userId}
      ) AS people
    ` as unknown as Promise<{ n: number }[]>,
  ])

  const events: SpotlightEvent[] = []
  for (const reaction of reactions) {
    if (!isReaction(reaction.reaction)) continue
    events.push({ kind: "reaction", name: displayName(reaction.name), reaction: reaction.reaction, at: iso(reaction.createdAt) })
  }
  for (const comment of comments) events.push({ kind: "comment", name: displayName(comment.name), at: iso(comment.createdAt) })
  const sendCount = Number(sends[0]?.n ?? 0)
  if (sendCount > 0) events.push({ kind: "sends", count: sendCount, at: iso(sends[0]?.at) })
  const viewCount = Number(views[0]?.n ?? 0)
  if (viewCount > 0) events.push({ kind: "views", count: viewCount, at: iso(views[0]?.at) })
  events.sort((a, b) => b.at.localeCompare(a.at))

  const names = [...new Set(events.flatMap((event) => ("name" in event ? [event.name] : [])))].slice(0, 3)
  return { sticker, people: Number(people[0]?.n ?? 0), names, events: events.slice(0, MAX_EVENTS) }
}

export type Friends = { names: string[]; total: number }

/** Quem reagiu ou comentou nas figurinhas da conta nos últimos 7 dias. Sem ordem de quem fez mais: é só quem passou. */
export async function recentFriends(userId: string): Promise<Friends> {
  const rows = (await db()`
    SELECT u.name, max(t.at) AS at FROM (
      SELECT r."userId", r."createdAt" AS at FROM sticker_reactions r JOIN stickers s ON s.id = r."stickerId"
      WHERE s."userId" = ${userId} AND r."userId" <> ${userId} AND r."createdAt" > now() - interval '7 days'
      UNION ALL
      SELECT c."userId", c."createdAt" FROM sticker_comments c JOIN stickers s ON s.id = c."stickerId"
      WHERE s."userId" = ${userId} AND c."userId" <> ${userId} AND c."hiddenAt" IS NULL AND c."createdAt" > now() - interval '7 days'
    ) AS t JOIN "user" u ON u.id = t."userId"
    GROUP BY u.id, u.name
    ORDER BY at DESC
  `) as { name: string | null }[]
  return { names: rows.slice(0, 6).map((row) => displayName(row.name)), total: rows.length }
}

export type Highlight = { id: string; title: string | null; thumbnailUrl: string }

/** Duas figurinhas públicas de outras pessoas com mais envios e reações na semana; empatadas, as mais novas. */
export async function homeHighlights(userId: string, limit = 2): Promise<Highlight[]> {
  return (await db()`
    SELECT s.id, s.title, s."thumbnailUrl" FROM stickers s
    WHERE NOT s."isPrivate" AND s."hiddenAt" IS NULL AND s."userId" IS DISTINCT FROM ${userId}
      AND s."videoUrl" NOT LIKE '%.public.blob.vercel-storage.com/%'
    ORDER BY
      (SELECT count(*) FROM sticker_sends ss WHERE ss."stickerId" = s.id AND ss."createdAt" > now() - interval '7 days')
      + (SELECT count(*) FROM sticker_reactions r WHERE r."stickerId" = s.id AND r."createdAt" > now() - interval '7 days') DESC,
      s."createdAt" DESC, s.id
    LIMIT ${limit}
  `) as Highlight[]
}

export type HomePack = { id: string; name: string; count: number; covers: string[]; viewers: number }

/** O pacote da conta mexido por último que tem figurinha, com quantas pessoas abriram o link dele. */
export async function homePack(userId: string): Promise<HomePack | null> {
  const rows = (await db()`
    SELECT p.id, p.name, list.count, list.covers,
      (SELECT count(*) FROM pack_views pv WHERE pv."packId" = p.id)::int AS viewers,
      GREATEST(p."updatedAt", list.added) AS touched
    FROM packs p
    CROSS JOIN LATERAL (
      SELECT count(*)::int AS count, max(ps."addedAt") AS added,
        (array_agg(s."thumbnailUrl" ORDER BY ps."addedAt" DESC))[1:3] AS covers
      FROM pack_stickers ps JOIN stickers s ON s.id = ps."stickerId"
      WHERE ps."packId" = p.id AND s."hiddenAt" IS NULL AND (NOT s."isPrivate" OR s."userId" IS NULL OR s."userId" = p."userId")
    ) AS list
    WHERE p."userId" = ${userId} AND list.count > 0
    ORDER BY touched DESC, p.id
    LIMIT 1
  `) as { id: string; name: string; count: number; covers: string[] | null; viewers: number }[]
  const row = rows[0]
  if (!row) return null
  return { id: row.id, name: row.name, count: Number(row.count), covers: (row.covers ?? []).filter(Boolean), viewers: Number(row.viewers) }
}

export type PublicPack = { id: string; name: string; ownerId: string; ownerName: string; stickers: Sticker[] }

/**
 * Pacote aberto pelo link, por qualquer pessoa: as mesmas figurinhas que o bot manda com PACOTE-<id>
 * (bot/src/source.ts), inclusive as privadas do dono, que escolheu compartilhar o pacote. Vazio ou inexistente: null.
 */
export async function getPublicPack(packId: string, viewer: string | null): Promise<PublicPack | null> {
  const sql = db()
  const packs = (await sql`
    SELECT p.id, p.name, p."userId", u.name AS "ownerName" FROM packs p JOIN "user" u ON u.id = p."userId"
    WHERE p.id = ${packId}
  `) as { id: string; name: string; userId: string; ownerName: string | null }[]
  const pack = packs[0]
  if (!pack) return null
  const rows = await sql`
    SELECT s.id, s.title, s."thumbnailUrl", s."videoUrl", s."whatsappUrl", s."sealedUrl", s.duration, s."createdAt", s.category, s."isPrivate",
      ${stickerStatsColumns(sql, sql`s.id`, viewer)}
    FROM pack_stickers ps JOIN stickers s ON s.id = ps."stickerId"
    WHERE ps."packId" = ${packId} AND s."hiddenAt" IS NULL AND (NOT s."isPrivate" OR s."userId" IS NULL OR s."userId" = ${pack.userId})
    ORDER BY ps."addedAt" ASC
  `
  const stickers = (rows as Parameters<typeof mapSticker>[0][]).map(mapSticker)
  if (stickers.length === 0) return null
  return { id: pack.id, name: pack.name, ownerId: pack.userId, ownerName: displayName(pack.ownerName), stickers }
}

/** Quantas pessoas, fora o dono, abriram o link do pacote. */
export async function packViewers(packId: string): Promise<number> {
  const rows = (await db()`SELECT count(*)::int AS n FROM pack_views WHERE "packId" = ${packId}`) as { n: number }[]
  return Number(rows[0]?.n ?? 0)
}

/** Chave de quem abriu: a conta ou, sem conta, um hash do IP (o IP não é guardado). */
export function packViewerKey(userId: string | null, headers: { get(name: string): string | null }) {
  if (userId) return `u:${userId}`
  return `ip:${createHash("sha256").update(`figsom-pacote:${clientAddress(headers)}`).digest("hex").slice(0, 24)}`
}

export async function recordPackView(packId: string, viewer: string) {
  await db()`
    INSERT INTO pack_views ("packId", viewer) VALUES (${packId}, ${viewer})
    ON CONFLICT ("packId", viewer) DO UPDATE SET "seenAt" = NOW()
  `
}
