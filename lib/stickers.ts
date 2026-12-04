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
  isPrivate?: boolean | null
  hiddenAt?: string | Date | null
  sortKey?: string
  sendCount?: number | string | null
}

/** Figurinhas por página do feed (divisível por 2, 3 e 4 colunas). */
export const GALLERY_PAGE_SIZE = 24

const SEED = /^[a-z0-9]{8,16}$/
const SORT_KEY = /^[0-2][0-9a-f]{32}$/
/** Publicadas há menos que isso, e ainda não vistas, vêm antes das outras. */
const NEW_STICKER_DAYS = 7

/** Semente nova a cada visita: o feed vem misturado e cada carregamento sai numa ordem diferente. */
export function newFeedSeed() {
  return crypto.randomUUID().replaceAll("-", "").slice(0, 12)
}

/**
 * Cursor = semente da ordem + chave da última figurinha + id, para desempatar.
 * A chave é a faixa (0 = nova e não vista, 1 = não vista, 2 = já vista) seguida do md5 de id + semente: dentro de
 * cada faixa a ordem é sorteada. A semente viaja no cursor, então a próxima página continua a mesma mistura.
 */
export function encodeCursor(seed: string, sortKey: string, id: string) {
  return Buffer.from(JSON.stringify([seed, sortKey, id])).toString("base64url")
}

export function decodeCursor(
  cursor: string | null | undefined,
): { seed: string; key: string; id: string } | null {
  if (!cursor || cursor.length > 200) return null
  try {
    const value = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"))
    if (!Array.isArray(value) || value.length !== 3) return null
    const [seed, key, id] = value
    if (typeof seed !== "string" || typeof key !== "string" || typeof id !== "string" || id.length > 64) return null
    if (!SEED.test(seed) || !SORT_KEY.test(key)) return null
    return { seed, key, id }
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
    // Um cursor inválido recomeça do zero com outra mistura, em vez de dar erro.
    const seed = cursor?.seed ?? newFeedSeed()
    // Busca mostra tudo na mesma faixa: quem procura pode estar atrás justamente de uma que já viu.
    const ranked = !pattern && !filters.sourceLink
    const seen = ranked ? (filters.seen ?? []) : []
    // A contagem de envios fica por fora da página já cortada: só conta as figurinhas que vão aparecer.
    const rows = (await sql`
      SELECT page.*,
        (SELECT count(*) FROM sticker_sends s WHERE s."stickerId" = page.id) AS "sendCount"
      FROM (
        SELECT * FROM (
          SELECT id, title, "thumbnailUrl", "videoUrl", "whatsappUrl", duration, "createdAt", category,
            (CASE
              WHEN NOT ${ranked}::boolean THEN '1'
              WHEN lower(left(id, 8)) = ANY(${seen}::text[]) THEN '2'
              WHEN "createdAt" > now() - make_interval(days => ${NEW_STICKER_DAYS}) THEN '0'
              ELSE '1'
            END || md5(id || ${seed}::text)) COLLATE "C" AS "sortKey"
          FROM stickers
          WHERE NOT "isPrivate" AND "hiddenAt" IS NULL
            AND (${filters.category}::text IS NULL OR category = ${filters.category})
            AND (
              ${filters.sourceLink ?? null}::text IS NULL
              OR "originLink" = ${filters.sourceLink ?? null}
              OR rtrim(regexp_replace(regexp_replace(lower(coalesce("sourceUrl", '')), '[?#].*$', ''), '^(https?://)?(www[.]|m[.])?', ''), '/')
                = ${filters.sourceLink ?? null}
            )
            AND (
              ${pattern}::text IS NULL
              OR translate(lower(coalesce(title, '')), ${SQL_ACCENTS_FROM}, ${SQL_ACCENTS_TO}) LIKE ${pattern}
            )
        ) AS feed
        WHERE ${cursor?.key ?? null}::text IS NULL
          OR ("sortKey", id COLLATE "C") > (${cursor?.key ?? null}::text COLLATE "C", ${cursor?.id ?? null}::text COLLATE "C")
        ORDER BY "sortKey", id COLLATE "C"
        LIMIT ${limit + 1}
      ) AS page
      ORDER BY "sortKey", id COLLATE "C"
    `) as StickerRow[]
    const page = rows.slice(0, limit)
    const last = page.at(-1)
    return {
      stickers: page.map(mapSticker),
      databaseConfigured: true,
      error: null,
      nextCursor: rows.length > limit && last?.sortKey ? encodeCursor(seed, last.sortKey, last.id) : null,
    }
  } catch (error) {
    unstable_rethrow(error)
    console.error("listStickers failed", safeErrorMessage(error))
    return {
      stickers: [],
      databaseConfigured: true,
      error: "Não foi possível carregar o feed.",
      nextCursor: null,
    }
  }
}

/** Uma figurinha do feed público, para /feed/[id]. Privada, fora do ar ou inexistente: null. */
export async function getPublicSticker(id: string): Promise<Sticker | null> {
  await io()
  const sql = getSql()
  if (!sql) return null
  try {
    const rows = (await sql`
      SELECT id, title, "thumbnailUrl", "videoUrl", "whatsappUrl", duration, "createdAt", category,
        (SELECT count(*) FROM sticker_sends s WHERE s."stickerId" = stickers.id) AS "sendCount"
      FROM stickers
      WHERE id = ${id} AND NOT "isPrivate" AND "hiddenAt" IS NULL
      LIMIT 1
    `) as StickerRow[]
    return rows[0] ? mapSticker(rows[0]) : null
  } catch (error) {
    unstable_rethrow(error)
    console.error("getPublicSticker failed", safeErrorMessage(error))
    return null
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
    isPrivate: row.isPrivate === true,
    ...(row.hiddenAt ? { isHidden: true } : {}),
    ...(row.sendCount != null ? { sendCount: Number(row.sendCount) || 0 } : {}),
  }
}
