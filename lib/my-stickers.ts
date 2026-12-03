import { getSql } from "@/lib/db"
import { PackError } from "@/lib/packs"
import { mapSticker } from "@/lib/stickers"
import type { Sticker } from "@/lib/types"

/** Figurinhas criadas por um usuário. Toda função recebe o id do dono e filtra por ele. */

function db() {
  const sql = getSql()
  if (!sql) throw new PackError("O banco ainda não está configurado.", 503)
  return sql
}

export async function listMyStickers(userId: string): Promise<Sticker[]> {
  const rows = await db()`
    SELECT id, title, "thumbnailUrl", "videoUrl", "whatsappUrl", duration, "createdAt", category, "isPrivate", "hiddenAt"
    FROM stickers
    WHERE "userId" = ${userId}
    ORDER BY "createdAt" DESC, id
  `
  return (rows as Parameters<typeof mapSticker>[0][]).map(mapSticker)
}

/** False quando a figurinha não existe ou é de outra pessoa. */
export async function setStickerPrivate(userId: string, stickerId: string, isPrivate: boolean): Promise<boolean> {
  const rows = await db()`
    UPDATE stickers SET "isPrivate" = ${isPrivate}
    WHERE id = ${stickerId} AND "userId" = ${userId}
    RETURNING id
  `
  return rows.length > 0
}
