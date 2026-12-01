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
  cursorAt?: string
}

/** Figurinhas por página da galeria (divisível por 2, 3 e 4 colunas). */
export const GALLERY_PAGE_SIZE = 24

/** `timestamptz::text` do Postgres, ex.: 2026-12-01 10:52:35.123456+00 */
const TIMESTAMP_TEXT = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(\.\d{1,6})?([+-]\d{2}(:?\d{2})?|Z)?$/

/** Cursor = createdAt exato do banco (com microssegundos) + id, para desempatar. */
export function encodeCursor(createdAt: string, id: string) {
  return Buffer.from(JSON.stringify([createdAt, id])).toString("base64url")
}

export function decodeCursor(cursor: string | null | undefined): { at: string; id: string } | null {
  if (!cursor || cursor.length > 200) return null
  try {
    const value = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"))
    if (!Array.isArray(value) || value.length !== 2) return null
    const [at, id] = value
    if (typeof at !== "string" || typeof id !== "string" || at.length > 64 || id.length > 64) return null
    if (!TIMESTAMP_TEXT.test(at)) return null
    return { at, id }
  } catch {
    return null
  }
}

/** `filters` já validados: busca normalizada (normalizeSearch) e slug de categoria conhecido. */
export async function listStickers(
  filters: GalleryFilters = { search: null, category: null },
  limit = GALLERY_PAGE_SIZE,
): Promise<GalleryResult> {
  await io()
  const sql = getSql()
  if (!sql) {
    return { stickers: [], databaseConfigured: false, error: null, nextCursor: null }
  }

  try {
    const pattern = filters.search ? likePattern(filters.search) : null
    const cursor = decodeCursor(filters.cursor)
    const rows = (await sql`
      SELECT id, title, "thumbnailUrl", "videoUrl", "whatsappUrl", duration, "createdAt", category,
        "createdAt"::text AS "cursorAt"
      FROM stickers
      WHERE (${filters.category}::text IS NULL OR category = ${filters.category})
        AND (
          ${pattern}::text IS NULL
          OR translate(lower(coalesce(title, '')), ${SQL_ACCENTS_FROM}, ${SQL_ACCENTS_TO}) LIKE ${pattern}
        )
        AND (
          ${cursor?.at ?? null}::timestamptz IS NULL
          OR ("createdAt", id) < (${cursor?.at ?? null}::timestamptz, ${cursor?.id ?? null}::text)
        )
      ORDER BY "createdAt" DESC, id DESC
      LIMIT ${limit + 1}
    `) as StickerRow[]
    const page = rows.slice(0, limit)
    const last = page.at(-1)
    return {
      stickers: page.map(mapSticker),
      databaseConfigured: true,
      error: null,
      nextCursor: rows.length > limit && last?.cursorAt ? encodeCursor(last.cursorAt, last.id) : null,
    }
  } catch (error) {
    unstable_rethrow(error)
    console.error("listStickers failed", safeErrorMessage(error))
    return {
      stickers: [],
      databaseConfigured: true,
      error: "Não foi possível carregar a galeria.",
      nextCursor: null,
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
