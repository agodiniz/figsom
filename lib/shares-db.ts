import { getSql } from "@/lib/db"
import { decodeCommentCursor, displayName, encodeCommentCursor } from "@/lib/comments"
import { shownName } from "@/lib/profiles"

/**
 * Enviar figurinhas para amigos dentro do app (sql/036_sticker_shares.sql). Amigo é quem se segue mutuamente: a
 * conta segue e é seguida de volta, as duas com perfil. Quem recebe vê em /recebidas.
 */

export class ShareError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

/** Amigos por vez no seletor de envio, e envios por página em /recebidas. */
export const FRIENDS_PAGE = 60
export const RECEIVED_PAGE = 30
/** Pessoas por envio: um grupo de amigos, não a lista toda. */
export const MAX_RECIPIENTS = 10

export type Friend = { handle: string; name: string; avatarUrl: string | null }

export type ReceivedShare = {
  stickerId: string
  title: string
  thumbnailUrl: string
  duration: number
  sentAt: string
  seen: boolean
  sender: Friend
}

function db() {
  const sql = getSql()
  if (!sql) throw new ShareError("O envio ainda não está ligado a um banco.", 503)
  return sql
}

/** Quem se segue mutuamente com a conta, com perfil, dos mais recentes primeiro. `search` filtra por @ ou nome. */
export async function listFriends(userId: string, search: string | null): Promise<Friend[]> {
  const term = search?.trim().replace(/^@/, "").toLowerCase().slice(0, 40) || null
  const like = term ? `%${term.replace(/[\\%_]/g, (char) => `\\${char}`)}%` : null
  const rows = (await db()`
    SELECT p.handle, u.name, p."displayName",
      CASE WHEN p."imagesHiddenAt" IS NULL THEN p."avatarUrl" END AS "avatarUrl"
    FROM follows mine
    JOIN follows back ON back."followerId" = mine."followedId" AND back."followedId" = mine."followerId"
    JOIN profiles p ON p."userId" = mine."followedId"
    JOIN "user" u ON u.id = p."userId"
    WHERE mine."followerId" = ${userId}
      AND (
        ${like}::text IS NULL
        OR p.handle LIKE ${like}
        OR LOWER(COALESCE(p."displayName", u.name, '')) LIKE ${like}
      )
    ORDER BY GREATEST(mine."createdAt", back."createdAt") DESC, p.handle
    LIMIT ${FRIENDS_PAGE}
  `) as { handle: string; name: string | null; displayName: string | null; avatarUrl: string | null }[]
  return rows.map((row) => ({
    handle: row.handle,
    name: shownName(row.displayName, row.name, displayName),
    avatarUrl: row.avatarUrl,
  }))
}

/**
 * Envia a figurinha para os amigos dos @apelidos. Só vai para quem se segue mutuamente com a conta; os outros ficam
 * de fora sem erro. A figurinha precisa estar pública e no ar. Responde quantos receberam e os ids deles.
 */
export async function shareSticker(
  senderId: string,
  stickerId: string,
  handles: string[],
): Promise<{ sent: number; recipientIds: string[] }> {
  const sql = db()
  const unique = [...new Set(handles)].slice(0, MAX_RECIPIENTS)
  if (unique.length === 0) throw new ShareError("Escolha pelo menos uma pessoa.", 400)
  const [sticker] = (await sql`
    SELECT id FROM stickers WHERE id = ${stickerId} AND NOT "isPrivate" AND "hiddenAt" IS NULL
  `) as { id: string }[]
  if (!sticker) throw new ShareError("Essa figurinha não está mais no ar.", 404)
  const rows = (await sql`
    INSERT INTO sticker_shares ("senderId", "recipientId", "stickerId")
    SELECT ${senderId}, p."userId", ${stickerId}
    FROM profiles p
    JOIN follows mine ON mine."followerId" = ${senderId} AND mine."followedId" = p."userId"
    JOIN follows back ON back."followerId" = p."userId" AND back."followedId" = ${senderId}
    WHERE p.handle = ANY(${unique}::text[])
    ON CONFLICT ("senderId", "recipientId", "stickerId") DO UPDATE SET "createdAt" = NOW(), "seenAt" = NULL
    RETURNING "recipientId"
  `) as { recipientId: string }[]
  if (rows.length === 0) throw new ShareError("Só dá para enviar para quem você segue e te segue de volta.", 403)
  return { sent: rows.length, recipientIds: rows.map((row) => row.recipientId) }
}

/** A caixa de quem recebe: das mais novas, só figurinhas ainda públicas e no ar. */
export async function listReceived(
  userId: string,
  cursorText: string | null | undefined,
): Promise<{ shares: ReceivedShare[]; nextCursor: string | null }> {
  const cursor = decodeCommentCursor(cursorText)
  const rows = (await db()`
    SELECT s.id AS "stickerId", s.title, s."thumbnailUrl", s.duration,
      sh."createdAt"::text AS "sentAt", sh."seenAt" IS NOT NULL AS seen, sh."senderId",
      p.handle, u.name, p."displayName",
      CASE WHEN p."imagesHiddenAt" IS NULL THEN p."avatarUrl" END AS "avatarUrl"
    FROM sticker_shares sh
    JOIN stickers s ON s.id = sh."stickerId" AND NOT s."isPrivate" AND s."hiddenAt" IS NULL
    JOIN profiles p ON p."userId" = sh."senderId"
    JOIN "user" u ON u.id = sh."senderId"
    WHERE sh."recipientId" = ${userId}
      AND (
        ${cursor?.createdAt ?? null}::timestamptz IS NULL
        OR (sh."createdAt", sh."stickerId") < (${cursor?.createdAt ?? null}::timestamptz, ${cursor?.id ?? null}::text)
      )
    ORDER BY sh."createdAt" DESC, sh."stickerId" DESC
    LIMIT ${RECEIVED_PAGE + 1}
  `) as {
    stickerId: string
    title: string | null
    thumbnailUrl: string
    duration: number
    sentAt: string
    seen: boolean
    senderId: string
    handle: string
    name: string | null
    displayName: string | null
    avatarUrl: string | null
  }[]
  const page = rows.slice(0, RECEIVED_PAGE)
  const last = page.at(-1)
  return {
    shares: page.map((row) => ({
      stickerId: row.stickerId,
      title: row.title || "Figurinha",
      thumbnailUrl: row.thumbnailUrl,
      duration: row.duration,
      sentAt: row.sentAt,
      seen: row.seen,
      sender: { handle: row.handle, name: shownName(row.displayName, row.name, displayName), avatarUrl: row.avatarUrl },
    })),
    nextCursor:
      rows.length > RECEIVED_PAGE && last ? encodeCommentCursor(last.sentAt, last.stickerId) : null,
  }
}

/** Quantos envios a conta ainda não viu (o ponto no avatar). */
export async function unseenCount(userId: string): Promise<number> {
  const [row] = (await db()`
    SELECT COUNT(*)::int AS count
    FROM sticker_shares sh
    JOIN stickers s ON s.id = sh."stickerId" AND NOT s."isPrivate" AND s."hiddenAt" IS NULL
    WHERE sh."recipientId" = ${userId} AND sh."seenAt" IS NULL
  `) as { count: number }[]
  return row?.count ?? 0
}

/** Abriu /recebidas: tudo o que estava lá passa a visto. */
export async function markReceivedSeen(userId: string) {
  const sql = db()
  await sql`UPDATE sticker_shares SET "seenAt" = NOW() WHERE "recipientId" = ${userId} AND "seenAt" IS NULL`
  // As notificações de envio são as mesmas figurinhas: vistas aqui, vistas lá.
  await sql`UPDATE notifications SET "seenAt" = NOW() WHERE "userId" = ${userId} AND kind = 'envio' AND "seenAt" IS NULL`
}
