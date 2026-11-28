import { unstable_rethrow } from "next/navigation"
import { io } from "next/cache"
import { getSql } from "@/lib/db"
import { safeErrorMessage } from "@/lib/sanitize"
import { likePattern, SQL_ACCENTS_FROM, SQL_ACCENTS_TO } from "@/lib/categories"
import type { GalleryFilters, GalleryResult, Sticker } from "@/lib/types"

type StickerRow = {
  id: string
  title: string | null
  thumbnailUrl: string
  videoUrl: string
  whatsappUrl: string | null
  duration: number | string
  createdAt: string | Date
  category?: string | null
}

/** `filters` já validados: busca normalizada (normalizeSearch) e slug de categoria conhecido. */
export async function listStickers(
  filters: GalleryFilters = { search: null, category: null },
): Promise<GalleryResult> {
  await io()
  const sql = getSql()
  if (!sql) {
    return { stickers: [], databaseConfigured: false, error: null }
  }

  try {
    const pattern = filters.search ? likePattern(filters.search) : null
    const rows = await sql`
      SELECT id, title, "thumbnailUrl", "videoUrl", "whatsappUrl", duration, "createdAt", category
      FROM stickers
      WHERE (${filters.category}::text IS NULL OR category = ${filters.category})
        AND (
          ${pattern}::text IS NULL
          OR translate(lower(coalesce(title, '')), ${SQL_ACCENTS_FROM}, ${SQL_ACCENTS_TO}) LIKE ${pattern}
        )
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
    category: row.category ?? null,
  }
}
