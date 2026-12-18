import { after } from "next/server"
import { unstable_rethrow } from "next/navigation"
import { cacheLife, cacheTag, io } from "next/cache"
import { getSql } from "@/lib/db"
import { safeErrorMessage } from "@/lib/sanitize"
import { isCategory, likePattern, SQL_ACCENTS_FROM, SQL_ACCENTS_TO } from "@/lib/categories"
import { authorKey } from "@/lib/analytics-server"
import { decodeCommentCursor, displayName, encodeCommentCursor } from "@/lib/comments"
import { parseCreator } from "@/lib/profiles"
import { tagCategory } from "@/lib/tags"
import { isReaction, parseReactionList, TOP_REACTIONS, type Reaction } from "@/lib/reactions"
import type { GalleryFilters, GalleryResult, Sticker } from "@/lib/types"
import { decodeRankedCursor, encodeRankedCursor, newSessionId } from "@/lib/feed-ranking"
import { buildSession, maybeRefreshScores, RANKING_TAG, readSession, SESSION_SIZE } from "@/lib/ranking"

type StickerRow = {
  id: string
  title: string | null
  thumbnailUrl: string
  videoUrl: string
  whatsappUrl: string | null
  sealedUrl?: string | null
  duration: number | string
  createdAt: string | Date
  category?: string | null
  isPrivate?: boolean | null
  hiddenAt?: string | Date | null
  userId?: string | null
  sortKey?: string
  sendCount?: number | string | null
  reactionCount?: number | string | null
  topReactions?: unknown
  myReaction?: string | null
  commentCount?: number | string | null
  commentPreview?: unknown
  creator?: unknown
  cursorAt?: string | null
}

/** Figurinhas por página do feed (divisível por 2, 3 e 4 colunas). */
export const GALLERY_PAGE_SIZE = 24

const SEED = /^[a-z0-9]{8,16}$/
const SORT_KEY = /^[0-9]{9}[0-9a-f]{32}$/
/** Categorias preferidas da conta que puxam figurinhas para a frente. */
const FAVORITE_CATEGORIES = 3

/** Semente nova a cada visita: o feed vem misturado e cada carregamento sai numa ordem diferente. */
export function newFeedSeed() {
  return crypto.randomUUID().replaceAll("-", "").slice(0, 12)
}

/**
 * Cursor da busca, da tag e do link (o feed sem filtro usa o de lib/feed-ranking.ts) = semente + chave da última
 * figurinha + id, para desempatar. A chave é a nota do algoritmo invertida (9 dígitos: a maior vem antes) seguida do
 * md5 de id + semente: as de nota igual saem sorteadas. A semente viaja no cursor: a próxima página continua a mesma
 * mistura. `favorites` ficou de um formato antigo e vem sempre vazio.
 */
export function encodeCursor(seed: string, sortKey: string, id: string, favorites: string[] = []) {
  return Buffer.from(JSON.stringify([seed, sortKey, id, favorites])).toString("base64url")
}

export function decodeCursor(
  cursor: string | null | undefined,
): { seed: string; key: string; id: string; favorites: string[] } | null {
  if (!cursor || cursor.length > 300) return null
  try {
    const value = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"))
    if (!Array.isArray(value) || value.length !== 4) return null
    const [seed, key, id, favorites] = value
    if (typeof seed !== "string" || typeof key !== "string" || typeof id !== "string" || id.length > 64) return null
    if (!SEED.test(seed) || !SORT_KEY.test(key)) return null
    if (!Array.isArray(favorites) || favorites.length > FAVORITE_CATEGORIES) return null
    if (!favorites.every((item) => typeof item === "string" && isCategory(item))) return null
    return { seed, key, id, favorites }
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
    const tag = filters.tag ?? null
    const tagCat = tag ? tagCategory(tag) : null
    // Sem busca, tag, link nem categoria: o feed ranqueado (lib/ranking.ts), com a nota de cada figurinha.
    if (!pattern && !filters.sourceLink && !tag && !filters.category) return await rankedStickers(sql, filters, limit)
    const cursor = decodeCursor(filters.cursor)
    // Um cursor inválido recomeça do zero com outra mistura, em vez de dar erro.
    const seed = cursor?.seed ?? newFeedSeed()
    const favorites: string[] = []
    // A reação de quem pede aparece também na busca (lá a conta não ordena nada).
    const viewer = filters.userId ?? null
    // Envios, reações e comentários ficam por fora da página já cortada: só contam as figurinhas que vão aparecer.
    const rows = (await sql`
      SELECT page.*,
        ${stickerStatsColumns(sql, sql`page.id`, viewer)}
      FROM (
        SELECT * FROM (
          SELECT id, title, "thumbnailUrl", "videoUrl", "whatsappUrl", "sealedUrl", duration, "createdAt", category, "userId",
            -- A nota do algoritmo primeiro (invertida, para a maior vir antes), sorteando as empatadas.
            (lpad((999999999 - least(floor(coalesce(sc.quality, (SELECT prior FROM ranking_state WHERE id = 1), 0) * 100000), 999999999))::bigint::text, 9, '0')
              || md5(id || ${seed}::text)) COLLATE "C" AS "sortKey"
          FROM stickers
          LEFT JOIN sticker_scores sc ON sc."stickerId" = stickers.id
          WHERE NOT "isPrivate" AND "hiddenAt" IS NULL
            -- Arquivo ainda no Vercel Blob suspenso (as enviadas pelo app antes do R2): fora do feed até migrar.
            AND "videoUrl" NOT LIKE '%.public.blob.vercel-storage.com/%'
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
            -- Tag (lib/tags.ts): a categoria dela ou a #palavra no nome. A tag só tem [a-z0-9_].
            AND (
              ${tag}::text IS NULL
              OR category = ${tagCat}::text
              OR translate(lower(coalesce(title, '')), ${SQL_ACCENTS_FROM}, ${SQL_ACCENTS_TO}) ~ ('#' || ${tag}::text || '([^a-z0-9_]|$)')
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
      nextCursor: rows.length > limit && last?.sortKey ? encodeCursor(seed, last.sortKey, last.id, favorites) : null,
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

/**
 * O feed ranqueado ("Para você", o mosaico do Explorar e a home): na primeira página, monta a ordem da visita inteira
 * com a nota de cada figurinha e o gosto de quem vê (lib/ranking.ts) e guarda em feed_sessions; as páginas seguintes
 * cortam dessa lista. Quando ela acaba, monta outra sem as que já foram. De tempos em tempos, depois de responder,
 * recalcula as notas.
 */
async function rankedStickers(sql: Sql, filters: GalleryFilters, limit: number): Promise<GalleryResult> {
  const viewerId = filters.userId ?? null
  const cursor = decodeRankedCursor(filters.cursor)
  const mode = cursor?.mode ?? (filters.surface === "explorar" ? "explorar" : "feed")
  let session = cursor?.session ?? ""
  let offset = cursor?.offset ?? 0
  let ids = cursor ? await readSession(sql, cursor.session) : null
  if (!ids || offset >= ids.length) {
    // Primeira página, visita que sumiu (aí recomeça) ou lista que acabou (aí continua sem as que já foram).
    const exclude = ids && offset >= ids.length ? ids : []
    offset = 0
    session = newSessionId()
    const viewer = { userId: viewerId, seen: filters.seen ?? [] }
    ids = await buildSession(sql, session, viewer, exclude, mode)
  }
  after(maybeRefreshScores)
  const pageIds = ids.slice(offset, offset + limit)
  const rows = pageIds.length
    ? ((await sql`
        SELECT s.id, s.title, s."thumbnailUrl", s."videoUrl", s."whatsappUrl", s."sealedUrl", s.duration, s."createdAt",
          s.category, s."userId",
          ${stickerStatsColumns(sql, sql`s.id`, viewerId)}
        FROM stickers s
        WHERE s.id = ANY(${pageIds}::text[]) AND NOT s."isPrivate" AND s."hiddenAt" IS NULL
      `) as StickerRow[])
    : []
  const byId = new Map(rows.map((row) => [row.id, row]))
  const page = pageIds.flatMap((id) => {
    const row = byId.get(id)
    return row ? [mapSticker(row)] : []
  })
  const next = offset + limit
  // Ainda tem na lista, ou a lista encheu (pode haver mais figurinhas fora dela).
  const more = next < ids.length || (ids.length >= SESSION_SIZE && pageIds.length > 0)
  return {
    stickers: page,
    databaseConfigured: true,
    error: null,
    nextCursor: more ? encodeRankedCursor(session, Math.min(next, ids.length), mode) : null,
  }
}

/** Quantas a fileira "Em alta agora" do Explorar mostra. */
export const TRENDING_LIMIT = 12

/**
 * "Em alta agora" do Explorar, como o do Instagram: as figurinhas públicas que mais renderam nos últimos 3 dias
 * (envios, pacotes, reações, comentários, áudio até o fim; sticker_scores.trend). Sem nada em alta, vazio.
 */
export async function listTrendingStickers(limit = TRENDING_LIMIT): Promise<Sticker[]> {
  await io()
  try {
    return await cachedTrendingStickers(limit)
  } catch (error) {
    unstable_rethrow(error)
    console.error("listTrendingStickers failed", safeErrorMessage(error))
    return []
  }
}

/** A fileira "Em alta agora" é igual para todo mundo: fica no cache compartilhado e renova junto com as notas. */
async function cachedTrendingStickers(limit: number): Promise<Sticker[]> {
  "use cache: remote"
  cacheLife({ stale: 300, revalidate: 900, expire: 3600 })
  cacheTag(RANKING_TAG)
  const sql = getSql()
  if (!sql) return []
  const rows = (await sql`
    SELECT s.id, s.title, s."thumbnailUrl", s."videoUrl", s."whatsappUrl", s."sealedUrl", s.duration, s."createdAt",
      s.category, s."userId"
    FROM sticker_scores sc
    JOIN stickers s ON s.id = sc."stickerId"
    WHERE sc.trend >= 1 AND NOT s."isPrivate" AND s."hiddenAt" IS NULL
      AND s."videoUrl" NOT LIKE '%.public.blob.vercel-storage.com/%'
    ORDER BY sc.trend DESC, sc.quality DESC, s.id
    LIMIT ${limit}
  `) as StickerRow[]
  return rows.map(mapSticker)
}

/** Uma figurinha do feed público, para /feed/[id]. Privada, fora do ar ou inexistente: null. */
export async function getPublicSticker(id: string, viewer: string | null = null): Promise<Sticker | null> {
  await io()
  try {
    // Sem conta (a maior parte de quem chega por link do WhatsApp e do Google), a página é igual para todos: vem do
    // cache compartilhado. Com conta, a reação e o "seguindo" são dela, então vai ao banco.
    if (!viewer) return await cachedPublicSticker(id)
    const sql = getSql()
    if (!sql) return null
    return await queryPublicSticker(sql, id, viewer)
  } catch (error) {
    unstable_rethrow(error)
    console.error("getPublicSticker failed", safeErrorMessage(error))
    return null
  }
}

/** Tag do cache da página de uma figurinha: quem esconde ou apaga chama revalidateTag com ela. */
export function stickerCacheTag(id: string) {
  return `figurinha:${id}`
}

/** Os totais podem atrasar até 5 minutos para quem não tem conta. Um erro do banco não fica no cache (lança). */
async function cachedPublicSticker(id: string): Promise<Sticker | null> {
  "use cache: remote"
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 })
  cacheTag(stickerCacheTag(id))
  const sql = getSql()
  if (!sql) return null
  return queryPublicSticker(sql, id, null)
}

async function queryPublicSticker(sql: Sql, id: string, viewer: string | null): Promise<Sticker | null> {
  const rows = (await sql`
    SELECT id, title, "thumbnailUrl", "videoUrl", "whatsappUrl", "sealedUrl", duration, "createdAt", category, "userId",
      ${stickerStatsColumns(sql, sql`stickers.id`, viewer)}
    FROM stickers
    WHERE id = ${id} AND "hiddenAt" IS NULL
      -- A privada só abre para a dona: depois de entrar pelo WhatsApp, a volta é para a página da figurinha.
      AND (NOT "isPrivate" OR ("userId" IS NOT NULL AND "userId" = ${viewer}))
      AND "videoUrl" NOT LIKE '%.public.blob.vercel-storage.com/%'
    LIMIT 1
  `) as StickerRow[]
  return rows[0] ? mapSticker(rows[0]) : null
}

export type ReactionSummary = { reactionCount: number; topReactions: Reaction[] }

/** Total de reações da figurinha e as mais usadas (para a pilha de ícones ao lado do total). */
export async function reactionSummary(sql: NonNullable<ReturnType<typeof getSql>>, stickerId: string): Promise<ReactionSummary> {
  const rows = (await sql`
    SELECT reaction, count(*) AS n FROM sticker_reactions WHERE "stickerId" = ${stickerId}
    GROUP BY reaction ORDER BY n DESC, reaction
  `) as { reaction: string; n: number | string }[]
  return {
    reactionCount: rows.reduce((total, row) => total + (Number(row.n) || 0), 0),
    topReactions: parseReactionList(rows.map((row) => row.reaction)),
  }
}

type Sql = NonNullable<ReturnType<typeof getSql>>
type SqlFragment = ReturnType<Sql>

/**
 * Envios, reações (total, as mais usadas e a de quem pede), comentários e a prévia de comentário de cada figurinha.
 * `stickerId`: a coluna do id na consulta de fora (como sql`page.id`). `viewer`: conta de quem pede, ou null.
 * Feed, /feed/[id] e pacotes usam as mesmas, para o modo Assistir mostrar o mesmo em todo lugar.
 */
export function stickerStatsColumns(sql: Sql, stickerId: SqlFragment, viewer: string | null) {
  // Os totais vêm das colunas que os gatilhos de sql/044_contadores.sql mantêm (antes era um count(*) por figurinha
  // em cada página). As reações mais usadas, a reação de quem vê e a prévia do comentário só são buscadas quando há
  // o que mostrar. As leituras de stat_n são pela chave primária: custam quase nada.
  const counts = {
    sendCount: sql`(SELECT stat_n."sendCount" FROM stickers stat_n WHERE stat_n.id = ${stickerId})`,
    reactionCount: sql`(SELECT stat_n."reactionCount" FROM stickers stat_n WHERE stat_n.id = ${stickerId})`,
    commentCount: sql`(SELECT stat_n."commentCount" FROM stickers stat_n WHERE stat_n.id = ${stickerId})`,
  }
  const count = (column: keyof typeof counts) => counts[column]
  return sql`
    ${count("sendCount")} AS "sendCount",
    ${count("reactionCount")} AS "reactionCount",
    CASE WHEN ${count("reactionCount")} > 0 THEN (SELECT array_agg(stat_top.reaction ORDER BY stat_top.n DESC, stat_top.reaction) FROM (
      SELECT stat_r.reaction, count(*) AS n FROM sticker_reactions stat_r WHERE stat_r."stickerId" = ${stickerId}
      GROUP BY stat_r.reaction ORDER BY n DESC, stat_r.reaction LIMIT ${TOP_REACTIONS}
    ) AS stat_top) END AS "topReactions",
    CASE WHEN ${viewer}::text IS NOT NULL THEN (
      SELECT stat_r.reaction FROM sticker_reactions stat_r WHERE stat_r."stickerId" = ${stickerId} AND stat_r."userId" = ${viewer}::text
    ) END AS "myReaction",
    ${count("commentCount")} AS "commentCount",
    CASE WHEN ${count("commentCount")} > 0 THEN ${commentPreviewColumn(sql, stickerId)} END AS "commentPreview",
    ${creatorColumn(sql, stickerId, viewer)}
  `
}

/**
 * O comentário da prévia embaixo do vídeo (só comentário, não resposta): o com mais reações; empatado, o mais novo.
 * `stickerId`: a coluna do id da figurinha na consulta de fora.
 */
function commentPreviewColumn(sql: Sql, stickerId: SqlFragment) {
  return sql`(
    SELECT json_build_object('name', stat_u.name, 'body', stat_pc.body)
    FROM sticker_comments stat_pc JOIN "user" stat_u ON stat_u.id = stat_pc."userId"
    WHERE stat_pc."stickerId" = ${stickerId} AND stat_pc."parentId" IS NULL AND stat_pc."hiddenAt" IS NULL
    ORDER BY (SELECT count(*) FROM comment_reactions stat_cr WHERE stat_cr."commentId" = stat_pc.id) DESC, stat_pc."createdAt" DESC, stat_pc.id DESC
    LIMIT 1
  )`
}

/**
 * Quem fez a figurinha, só se a conta tem perfil público: @apelido, nome, se quem vê segue e se é a própria conta.
 * As do coletor vêm como o perfil da casa ({ house: true }). Sem perfil, null: a figurinha continua anônima no feed.
 */
function creatorColumn(sql: Sql, stickerId: SqlFragment, viewer: string | null) {
  return sql`(
    SELECT coalesce((SELECT json_build_object(
      'handle', stat_pr.handle,
      'name', stat_cu.name,
      'displayName', stat_pr."displayName",
      'avatarUrl', CASE WHEN stat_pr."imagesHiddenAt" IS NULL THEN stat_pr."avatarUrl" END,
      'following', EXISTS (
        SELECT 1 FROM follows stat_f WHERE stat_f."followerId" = ${viewer}::text AND stat_f."followedId" = stat_pr."userId"
      ),
      'mine', stat_pr."userId" = ${viewer}::text
    )
    FROM stickers stat_cs
    JOIN profiles stat_pr ON stat_pr."userId" = stat_cs."userId"
    JOIN "user" stat_cu ON stat_cu.id = stat_pr."userId"
    WHERE stat_cs.id = ${stickerId}
    ), (
      -- Publicada pelo coletor (sem conta, com o vídeo de origem): o perfil da casa, figurinhascomaudio.app.
      SELECT json_build_object('house', true) FROM stickers stat_hs
      WHERE stat_hs.id = ${stickerId} AND stat_hs."userId" IS NULL AND stat_hs."sourceUrl" IS NOT NULL
    ))
  ) AS "creator"`
}

/**
 * Figurinhas públicas de quem tem perfil, da mais nova para a mais velha: as de uma conta (página do perfil), as de
 * todos que a conta segue (aba "Seguindo" do feed) ou as do perfil da casa (publicadas pelo coletor). O cursor é a
 * data e o id da última, como nos comentários.
 */
export async function listCreatorStickers(
  source: { ownerId: string } | { followerId: string } | { house: true },
  viewer: string | null,
  cursorText: string | null | undefined,
  limit = GALLERY_PAGE_SIZE,
): Promise<GalleryResult> {
  await io()
  const sql = getSql()
  if (!sql) return { stickers: [], databaseConfigured: false, error: null, nextCursor: null }
  const ownerId = "ownerId" in source ? source.ownerId : null
  const followerId = "followerId" in source ? source.followerId : null
  const house = "house" in source
  const cursor = decodeCommentCursor(cursorText)
  try {
    const rows = (await sql`
      SELECT page.*,
        ${stickerStatsColumns(sql, sql`page.id`, viewer)}
      FROM (
        SELECT s.id, s.title, s."thumbnailUrl", s."videoUrl", s."whatsappUrl", s."sealedUrl", s.duration, s."createdAt",
          s.category, s."userId", s."createdAt"::text AS "cursorAt"
        FROM stickers s
        WHERE NOT s."isPrivate" AND s."hiddenAt" IS NULL
          AND s."videoUrl" NOT LIKE '%.public.blob.vercel-storage.com/%'
          AND (
            CASE WHEN ${house}::boolean THEN s."userId" IS NULL AND s."sourceUrl" IS NOT NULL
            ELSE EXISTS (SELECT 1 FROM profiles p WHERE p."userId" = s."userId") END
          )
          AND (${ownerId}::text IS NULL OR s."userId" = ${ownerId})
          AND (${followerId}::text IS NULL OR s."userId" IN (
            SELECT f."followedId" FROM follows f WHERE f."followerId" = ${followerId}
          ))
          AND (
            ${cursor?.createdAt ?? null}::timestamptz IS NULL
            OR (s."createdAt", s.id) < (${cursor?.createdAt ?? null}::timestamptz, ${cursor?.id ?? null}::text)
          )
        ORDER BY s."createdAt" DESC, s.id DESC
        LIMIT ${limit + 1}
      ) AS page
      ORDER BY page."createdAt" DESC, page.id DESC
    `) as StickerRow[]
    const page = rows.slice(0, limit)
    const last = page.at(-1)
    return {
      stickers: page.map(mapSticker),
      databaseConfigured: true,
      error: null,
      nextCursor: rows.length > limit && last?.cursorAt ? encodeCommentCursor(last.cursorAt, last.id) : null,
    }
  } catch (error) {
    unstable_rethrow(error)
    console.error("listCreatorStickers failed", safeErrorMessage(error))
    return { stickers: [], databaseConfigured: true, error: "Não foi possível carregar as figurinhas.", nextCursor: null }
  }
}

/** Quantas a aba "Populares" do perfil mostra (sem paginar). */
export const POPULAR_LIMIT = 48

/**
 * Aba "Populares" do perfil: as figurinhas públicas da conta mais mandadas pelo WhatsApp e, empatadas, com mais
 * reações. Sem cursor: só as POPULAR_LIMIT primeiras.
 */
export async function listPopularCreatorStickers(ownerId: string, viewer: string | null): Promise<GalleryResult> {
  await io()
  const sql = getSql()
  if (!sql) return { stickers: [], databaseConfigured: false, error: null, nextCursor: null }
  try {
    const rows = (await sql`
      SELECT page.*,
        ${stickerStatsColumns(sql, sql`page.id`, viewer)}
      FROM (
        SELECT s.id, s.title, s."thumbnailUrl", s."videoUrl", s."whatsappUrl", s."sealedUrl", s.duration, s."createdAt",
          s.category, s."userId",
          (SELECT count(*) FROM sticker_sends ss WHERE ss."stickerId" = s.id) AS sends,
          (SELECT count(*) FROM sticker_reactions sr WHERE sr."stickerId" = s.id) AS reactions
        FROM stickers s
        WHERE s."userId" = ${ownerId} AND NOT s."isPrivate" AND s."hiddenAt" IS NULL
          AND s."videoUrl" NOT LIKE '%.public.blob.vercel-storage.com/%'
        ORDER BY sends DESC, reactions DESC, s."createdAt" DESC, s.id DESC
        LIMIT ${POPULAR_LIMIT}
      ) AS page
      ORDER BY page.sends DESC, page.reactions DESC, page."createdAt" DESC, page.id DESC
    `) as StickerRow[]
    return { stickers: rows.map(mapSticker), databaseConfigured: true, error: null, nextCursor: null }
  } catch (error) {
    unstable_rethrow(error)
    console.error("listPopularCreatorStickers failed", safeErrorMessage(error))
    return { stickers: [], databaseConfigured: true, error: "Não foi possível carregar as figurinhas.", nextCursor: null }
  }
}

function parseCommentPreview(value: unknown): Sticker["commentPreview"] {
  const data = typeof value === "string" ? safeJson(value) : value
  if (!data || typeof data !== "object") return null
  const { name, body } = data as { name?: unknown; body?: unknown }
  if (typeof body !== "string" || !body) return null
  return { author: displayName(typeof name === "string" ? name : null), body }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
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
    ...(row.sealedUrl ? { sealedUrl: row.sealedUrl } : {}),
    duration: Number(row.duration),
    createdAt: Number.isNaN(created.getTime()) ? new Date(0).toISOString() : created.toISOString(),
    category: row.category ?? null,
    isPrivate: row.isPrivate === true,
    ...(row.hiddenAt ? { isHidden: true } : {}),
    ...(row.userId !== undefined ? { author: authorKey(row.userId) } : {}),
    ...(row.sendCount != null ? { sendCount: Number(row.sendCount) || 0 } : {}),
    ...(row.reactionCount != null ? { reactionCount: Number(row.reactionCount) || 0 } : {}),
    ...(row.topReactions !== undefined ? { topReactions: parseReactionList(row.topReactions) } : {}),
    ...(row.myReaction !== undefined ? { myReaction: isReaction(row.myReaction) ? row.myReaction : null } : {}),
    ...(row.commentCount != null ? { commentCount: Number(row.commentCount) || 0 } : {}),
    ...(row.commentPreview !== undefined ? { commentPreview: parseCommentPreview(row.commentPreview) } : {}),
    ...(row.creator !== undefined ? { creator: parseCreator(row.creator, displayName) } : {}),
  }
}
