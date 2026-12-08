import { getSql } from "@/lib/db"
import { MAX_PACKS_PER_USER, MAX_STICKERS_PER_PACK } from "@/lib/pack-rules"
import { mapSticker, stickerStatsColumns } from "@/lib/stickers"
import type { Sticker } from "@/lib/types"

/**
 * Pacotes de um usuário. Toda função recebe o id do dono e filtra por ele. Figurinha privada com dono só
 * aparece nos pacotes dele: se virar privada, some dos pacotes dos outros (e volta se virar pública).
 */

export type Pack = {
  id: string
  name: string
  count: number
  covers: string[]
  createdAt: string
}

export type PackWithStickers = Pack & { stickers: Sticker[] }

export class PackError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

function db() {
  const sql = getSql()
  if (!sql) throw new PackError("O banco ainda não está configurado.", 503)
  return sql
}

type PackRow = {
  id: string
  name: string
  count: number | string
  covers: string[] | null
  createdAt: string | Date
}

function mapPack(row: PackRow): Pack {
  const created = row.createdAt instanceof Date ? row.createdAt : new Date(row.createdAt)
  return {
    id: row.id,
    name: row.name,
    count: Number(row.count),
    covers: (row.covers ?? []).filter(Boolean),
    createdAt: Number.isNaN(created.getTime()) ? new Date(0).toISOString() : created.toISOString(),
  }
}

export async function listPacks(userId: string): Promise<Pack[]> {
  const rows = await db()`
    SELECT f.id, f.name, f."createdAt",
      (
        SELECT count(*) FROM pack_stickers fs
        JOIN stickers s ON s.id = fs."stickerId"
        WHERE fs."packId" = f.id AND s."hiddenAt" IS NULL AND (NOT s."isPrivate" OR s."userId" IS NULL OR s."userId" = f."userId")
      ) AS count,
      ARRAY(
        SELECT s."thumbnailUrl" FROM pack_stickers fs
        JOIN stickers s ON s.id = fs."stickerId"
        WHERE fs."packId" = f.id AND s."hiddenAt" IS NULL AND (NOT s."isPrivate" OR s."userId" IS NULL OR s."userId" = f."userId")
        ORDER BY fs."addedAt" DESC
        LIMIT 4
      ) AS covers
    FROM packs f
    WHERE f."userId" = ${userId}
    ORDER BY f."createdAt" DESC
  `
  return (rows as PackRow[]).map(mapPack)
}

/** Ids dos pacotes do usuário que já têm a figurinha. */
export async function packsWithSticker(userId: string, stickerId: string): Promise<string[]> {
  const rows = await db()`
    SELECT fs."packId" AS id FROM pack_stickers fs
    JOIN packs f ON f.id = fs."packId"
    WHERE f."userId" = ${userId} AND fs."stickerId" = ${stickerId}
  `
  return (rows as { id: string }[]).map((row) => row.id)
}

export async function getPack(userId: string, packId: string): Promise<PackWithStickers | null> {
  const sql = db()
  const packs = (await sql`
    SELECT id, name, "createdAt", 0 AS count, NULL AS covers
    FROM packs WHERE id = ${packId} AND "userId" = ${userId}
  `) as PackRow[]
  if (!packs[0]) return null
  const rows = await sql`
    SELECT s.id, s.title, s."thumbnailUrl", s."videoUrl", s."whatsappUrl", s."sealedUrl", s.duration, s."createdAt", s.category, s."isPrivate", s."userId",
      ${stickerStatsColumns(sql, sql`s.id`, userId)}
    FROM pack_stickers fs
    JOIN stickers s ON s.id = fs."stickerId"
    WHERE fs."packId" = ${packId} AND s."hiddenAt" IS NULL AND (NOT s."isPrivate" OR s."userId" IS NULL OR s."userId" = ${userId})
    ORDER BY fs."addedAt" ASC
  `
  const stickers = (rows as Parameters<typeof mapSticker>[0][]).map(mapSticker)
  const pack = mapPack(packs[0])
  return { ...pack, count: stickers.length, covers: stickers.slice(-4).map((s) => s.thumbnailUrl), stickers }
}

export async function createPack(userId: string, name: string): Promise<Pack> {
  const sql = db()
  const id = crypto.randomUUID()
  // Conta e insere numa instrução só, para o limite valer mesmo com dois cliques seguidos.
  const rows = (await sql`
    INSERT INTO packs (id, "userId", name)
    SELECT ${id}, ${userId}, ${name}
    WHERE (SELECT count(*) FROM packs WHERE "userId" = ${userId}) < ${MAX_PACKS_PER_USER}
    RETURNING id, name, "createdAt", 0 AS count, NULL AS covers
  `) as PackRow[]
  if (!rows[0]) throw new PackError(`Você já tem ${MAX_PACKS_PER_USER} pacotes. Apague um para criar outro.`, 409)
  return mapPack(rows[0])
}

export async function renamePack(userId: string, packId: string, name: string): Promise<boolean> {
  const rows = await db()`
    UPDATE packs SET name = ${name}, "updatedAt" = NOW()
    WHERE id = ${packId} AND "userId" = ${userId}
    RETURNING id
  `
  return rows.length > 0
}

export async function deletePack(userId: string, packId: string): Promise<boolean> {
  const rows = await db()`
    DELETE FROM packs WHERE id = ${packId} AND "userId" = ${userId} RETURNING id
  `
  return rows.length > 0
}

export async function addStickerToPack(userId: string, packId: string, stickerId: string): Promise<void> {
  const sql = db()
  const owned = (await sql`
    SELECT
      EXISTS (SELECT 1 FROM packs WHERE id = ${packId} AND "userId" = ${userId}) AS pack,
      EXISTS (
        SELECT 1 FROM stickers s
        WHERE s.id = ${stickerId} AND s."hiddenAt" IS NULL AND (NOT s."isPrivate" OR s."userId" IS NULL OR s."userId" = ${userId})
      ) AS sticker
  `) as { pack: boolean; sticker: boolean }[]
  if (!owned[0]?.pack) throw new PackError("Pacote não encontrado.", 404)
  if (!owned[0]?.sticker) throw new PackError("Figurinha não encontrada.", 404)
  const rows = await sql`
    INSERT INTO pack_stickers ("packId", "stickerId")
    SELECT ${packId}, ${stickerId}
    WHERE (SELECT count(*) FROM pack_stickers WHERE "packId" = ${packId}) < ${MAX_STICKERS_PER_PACK}
    ON CONFLICT DO NOTHING
    RETURNING "packId"
  `
  if (rows.length === 0) {
    const already = await sql`
      SELECT 1 FROM pack_stickers WHERE "packId" = ${packId} AND "stickerId" = ${stickerId}
    `
    if (already.length > 0) return
    throw new PackError(`Um pacote guarda até ${MAX_STICKERS_PER_PACK} figurinhas.`, 409)
  }
  await sql`UPDATE packs SET "updatedAt" = NOW() WHERE id = ${packId}`
}

export async function removeStickerFromPack(userId: string, packId: string, stickerId: string): Promise<boolean> {
  const rows = await db()`
    DELETE FROM pack_stickers fs
    USING packs f
    WHERE fs."packId" = f.id AND f.id = ${packId} AND f."userId" = ${userId} AND fs."stickerId" = ${stickerId}
    RETURNING fs."stickerId"
  `
  return rows.length > 0
}
