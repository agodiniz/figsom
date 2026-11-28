import { unstable_rethrow } from "next/navigation"
import { io } from "next/cache"
import { getSql } from "@/lib/db"
import { safeErrorMessage } from "@/lib/sanitize"
import type { GalleryResult, Sticker } from "@/lib/types"

type StickerRow = {
  id: string
  title: string | null
  thumbnailUrl: string
  videoUrl: string
  whatsappUrl: string | null
  duration: number | string
  createdAt: string | Date
}

export async function listStickers(): Promise<GalleryResult> {
  await io()
  const sql = getSql()
  if (!sql) {
    return { stickers: [], databaseConfigured: false, error: null }
  }

  try {
    const rows = await sql`
      SELECT id, title, "thumbnailUrl", "videoUrl", "whatsappUrl", duration, "createdAt"
      FROM stickers
      ORDER BY "createdAt" DESC
      LIMIT 60
    `
    return {
      stickers: (rows as StickerRow[]).map(mapSticker),
      databaseConfigured: true,
      error: null,
    }
  } catch (error) {
    unstable_rethrow(error)
    console.error("listStickers failed", safeErrorMessage(error))
    return {
      stickers: [],
      databaseConfigured: true,
      error: "Não foi possível carregar a galeria.",
    }
  }
}

export function mapSticker(row: StickerRow): Sticker {
  const created =
    row.createdAt instanceof Date ? row.createdAt : new Date(row.createdAt)
  return {
    id: row.id,
    title: row.title,
    thumbnailUrl: row.thumbnailUrl,
    videoUrl: row.videoUrl,
    whatsappUrl: row.whatsappUrl || row.videoUrl,
    duration: Number(row.duration),
    createdAt: Number.isNaN(created.getTime()) ? new Date(0).toISOString() : created.toISOString(),
  }
}
