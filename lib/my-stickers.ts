import { getSql } from "@/lib/db"
import { PackError } from "@/lib/packs"
import { mapSticker, stickerStatsColumns } from "@/lib/stickers"
import type { Sticker } from "@/lib/types"

/** Figurinhas criadas por um usuário. Toda função recebe o id do dono e filtra por ele. */

function db() {
  const sql = getSql()
  if (!sql) throw new PackError("O banco ainda não está configurado.", 503)
  return sql
}

export async function listMyStickers(userId: string): Promise<Sticker[]> {
  const sql = db()
  // Com envios, reações e comentários, para o modo Assistir mostrar o mesmo que o feed.
  const rows = await sql`
    SELECT id, title, "thumbnailUrl", "videoUrl", "whatsappUrl", "sealedUrl", duration, "createdAt", category, "isPrivate", "hiddenAt", "userId",
      ${stickerStatsColumns(sql, sql`stickers.id`, userId)}
    FROM stickers
    WHERE "userId" = ${userId}
    ORDER BY "createdAt" DESC, id
  `
  return (rows as Parameters<typeof mapSticker>[0][]).map((row) => ({ ...mapSticker(row), isMine: true }))
}

/** Uma figurinha do próprio usuário, pública ou privada (a figurinha pronta de /criar?pronta=<id>). */
export async function getMySticker(userId: string, stickerId: string): Promise<Sticker | null> {
  const rows = await db()`
    SELECT id, title, "thumbnailUrl", "videoUrl", "whatsappUrl", "sealedUrl", duration, "createdAt", category, "isPrivate", "hiddenAt", "userId"
    FROM stickers
    WHERE id = ${stickerId} AND "userId" = ${userId}
    LIMIT 1
  `
  const row = (rows as Parameters<typeof mapSticker>[0][])[0]
  return row ? { ...mapSticker(row), isMine: true } : null
}

/**
 * Muda a visibilidade. Null quando a figurinha não existe ou é de outra pessoa; senão, a visibilidade de antes
 * (`wasPrivate`), a categoria e a duração, para o evento de publicar ou tirar do feed.
 */
export async function setStickerPrivate(
  userId: string,
  stickerId: string,
  isPrivate: boolean,
): Promise<{ wasPrivate: boolean; category: string | null; duration: number } | null> {
  const rows = (await db()`
    WITH before AS (SELECT id, "isPrivate" FROM stickers WHERE id = ${stickerId} AND "userId" = ${userId})
    UPDATE stickers s SET "isPrivate" = ${isPrivate}
    FROM before
    WHERE s.id = before.id
    RETURNING before."isPrivate" AS "wasPrivate", s.category, s.duration
  `) as { wasPrivate: boolean; category: string | null; duration: number | string }[]
  if (!rows[0]) return null
  return { wasPrivate: rows[0].wasPrivate === true, category: rows[0].category ?? null, duration: Number(rows[0].duration) || 0 }
}
