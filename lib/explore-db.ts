import { unstable_rethrow } from "next/navigation"
import { io } from "next/cache"
import { getSql } from "@/lib/db"
import { displayName } from "@/lib/comments"
import { likePattern, normalizeSearch, SQL_ACCENTS_FROM, SQL_ACCENTS_TO } from "@/lib/categories"
import { HOUSE_HANDLE, shownName, type ProfileListItem } from "@/lib/profiles"
import { safeErrorMessage } from "@/lib/sanitize"
import { matchingCategoryTags, normalizeTag } from "@/lib/tags"

/** Resultados por aba da busca do Explorar (perfis e tags não paginam). */
export const EXPLORE_RESULTS = 30

type Sql = NonNullable<ReturnType<typeof getSql>>

/** Figurinhas públicas e no ar, como no feed. `s` é o apelido da tabela stickers. */
function publicSticker(sql: Sql) {
  return sql`NOT s."isPrivate" AND s."hiddenAt" IS NULL AND s."videoUrl" NOT LIKE '%.public.blob.vercel-storage.com/%'`
}

export type ProfileResult = ProfileListItem & { stickerCount: number; followerCount: number; house?: boolean }

/**
 * Aba "Perfis" da busca: @apelido, nome de exibição ou nome da conta com o texto, sem acento. Primeiro quem começa com
 * o texto, depois quem tem mais seguidores. O perfil da casa entra quando o texto bate com o nome dele.
 */
export async function searchProfiles(query: string, viewer: string | null): Promise<ProfileResult[]> {
  await io()
  const sql = getSql()
  const text = normalizeSearch(query.replace(/^@+/, ""))
  if (!sql || !text) return []
  const pattern = likePattern(text)
  const prefix = `${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
  try {
    const rows = (await sql`
      SELECT p."userId", p.handle, u.name, p."displayName", p.bio,
        CASE WHEN p."imagesHiddenAt" IS NULL THEN p."avatarUrl" END AS "avatarUrl",
        (SELECT count(*) FROM follows f WHERE f."followedId" = p."userId") AS "followerCount",
        (SELECT count(*) FROM stickers s WHERE s."userId" = p."userId" AND ${publicSticker(sql)}) AS "stickerCount",
        EXISTS (SELECT 1 FROM follows v WHERE v."followerId" = ${viewer}::text AND v."followedId" = p."userId") AS following,
        EXISTS (SELECT 1 FROM follows v WHERE v."followerId" = p."userId" AND v."followedId" = ${viewer}::text) AS "followsYou"
      FROM profiles p JOIN "user" u ON u.id = p."userId"
      WHERE p.handle LIKE ${pattern}
        OR translate(lower(coalesce(p."displayName", '')), ${SQL_ACCENTS_FROM}, ${SQL_ACCENTS_TO}) LIKE ${pattern}
        OR translate(lower(coalesce(u.name, '')), ${SQL_ACCENTS_FROM}, ${SQL_ACCENTS_TO}) LIKE ${pattern}
      ORDER BY (p.handle LIKE ${prefix}) DESC, "followerCount" DESC, p.handle
      LIMIT ${EXPLORE_RESULTS}
    `) as {
      userId: string
      handle: string
      name: string | null
      displayName: string | null
      bio: string | null
      avatarUrl: string | null
      followerCount: number | string
      stickerCount: number | string
      following: boolean
      followsYou: boolean
    }[]
    const people: ProfileResult[] = rows.map((row) => ({
      handle: row.handle,
      name: shownName(row.displayName, row.name, displayName),
      bio: row.bio,
      avatarUrl: row.avatarUrl,
      following: row.following === true,
      followsYou: row.followsYou === true,
      mine: row.userId === viewer,
      followerCount: Number(row.followerCount) || 0,
      stickerCount: Number(row.stickerCount) || 0,
    }))
    const compact = text.replace(/[^a-z0-9]/g, "")
    if (compact.length >= 2 && "figurinhascomaudioapp".includes(compact)) {
      people.unshift({ ...(await houseProfile()), mine: false, following: false, followsYou: false })
    }
    return people.slice(0, EXPLORE_RESULTS)
  } catch (error) {
    unstable_rethrow(error)
    console.error("searchProfiles failed", safeErrorMessage(error))
    return []
  }
}

/** O perfil da casa: as figurinhas publicadas pelo coletor (sem conta, com o vídeo de origem). */
export async function houseProfile(): Promise<ProfileResult & { house: true }> {
  await io()
  const sql = getSql()
  let stickerCount = 0
  if (sql) {
    try {
      const rows = (await sql`
        SELECT count(*) AS n FROM stickers s
        WHERE s."userId" IS NULL AND s."sourceUrl" IS NOT NULL AND ${publicSticker(sql)}
      `) as { n: number | string }[]
      stickerCount = Number(rows[0]?.n) || 0
    } catch (error) {
      unstable_rethrow(error)
      console.error("houseProfile failed", safeErrorMessage(error))
    }
  }
  return {
    handle: HOUSE_HANDLE,
    name: HOUSE_HANDLE,
    bio: "As figurinhas com áudio que a equipe escolhe e publica. Ouça, reaja e mande no seu WhatsApp.",
    avatarUrl: null,
    following: false,
    followsYou: false,
    mine: false,
    followerCount: 0,
    stickerCount,
    house: true,
  }
}

export type TagResult = { tag: string; count: number; label: string | null }

/**
 * Aba "Tags" da busca: as categorias que batem com o texto (#memes, #bomdia) e as #palavras escritas nos nomes das
 * figurinhas que começam ou contêm o texto, com quantas figurinhas cada uma tem. As mais usadas primeiro.
 */
export async function searchTags(query: string): Promise<TagResult[]> {
  await io()
  const sql = getSql()
  const tag = normalizeTag(query)
  const categories = matchingCategoryTags(query)
  if (!sql || (!tag && categories.length === 0)) return []
  try {
    const [categoryRows, hashtagRows] = await Promise.all([
      categories.length
        ? (sql`
            SELECT s.category, count(*) AS n FROM stickers s
            WHERE s.category = ANY(${categories.map((item) => item.category)}::text[]) AND ${publicSticker(sql)}
            GROUP BY s.category
          `.then((rows) => rows as { category: string; n: number | string }[]))
        : [],
      tag
        ? (sql`
            SELECT tag, count(DISTINCT id) AS n FROM (
              SELECT s.id, m[1] AS tag
              FROM stickers s,
                regexp_matches(translate(lower(coalesce(s.title, '')), ${SQL_ACCENTS_FROM}, ${SQL_ACCENTS_TO}), '#([a-z0-9_]{2,40})', 'g') AS m
              WHERE s.title LIKE '%#%' AND ${publicSticker(sql)}
            ) AS found
            WHERE tag LIKE ${likePattern(tag)}
            GROUP BY tag
            ORDER BY n DESC, tag
            LIMIT ${EXPLORE_RESULTS}
          `.then((rows) => rows as { tag: string; n: number | string }[]))
        : [],
    ])
    const results = new Map<string, TagResult>()
    for (const item of categories) {
      const count = Number(categoryRows.find((row) => row.category === item.category)?.n) || 0
      if (count) results.set(item.tag, { tag: item.tag, count, label: item.label })
    }
    for (const row of hashtagRows) {
      const current = results.get(row.tag)
      const count = Number(row.n) || 0
      results.set(row.tag, { tag: row.tag, count: (current?.count ?? 0) + count, label: current?.label ?? null })
    }
    return [...results.values()]
      .sort((a, b) => Number(b.tag === tag) - Number(a.tag === tag) || b.count - a.count || a.tag.localeCompare(b.tag))
      .slice(0, EXPLORE_RESULTS)
  } catch (error) {
    unstable_rethrow(error)
    console.error("searchTags failed", safeErrorMessage(error))
    return []
  }
}

/** Quantas figurinhas a tag tem, para o topo de /explorar?tag=. */
export async function tagCount(tag: string, category: string | null): Promise<number> {
  await io()
  const sql = getSql()
  if (!sql) return 0
  try {
    const rows = (await sql`
      SELECT count(*) AS n FROM stickers s
      WHERE ${publicSticker(sql)}
        AND (
          s.category = ${category}::text
          OR translate(lower(coalesce(s.title, '')), ${SQL_ACCENTS_FROM}, ${SQL_ACCENTS_TO}) ~ ('#' || ${tag}::text || '([^a-z0-9_]|$)')
        )
    `) as { n: number | string }[]
    return Number(rows[0]?.n) || 0
  } catch (error) {
    unstable_rethrow(error)
    console.error("tagCount failed", safeErrorMessage(error))
    return 0
  }
}
