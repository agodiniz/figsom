import { getSql } from "@/lib/db"
import { safeErrorMessage } from "@/lib/sanitize"
import { TASTE_REACTIONS } from "@/lib/reactions"
import { rankFeed, type Candidate } from "@/lib/feed-ranking"

type Sql = NonNullable<ReturnType<typeof getSql>>

/** De quanto em quanto tempo a nota das figurinhas é recalculada. */
const REFRESH_MINUTES = 10
/** Meia-vida dos sinais na nota (dias): o que aconteceu há 14 dias pesa metade. */
const HALF_LIFE_DAYS = 14
/** Aparições "de mentira" que toda figurinha começa tendo, com a média do site: segura quem tem pouco dado. */
const PRIOR_EXPOSURE = 20
/** Figurinhas guardadas na ordem de cada visita. Passando disso, monta outra sem as que já foram. */
export const SESSION_SIZE = 600
/** Candidatas lidas do banco por visita. */
const MAX_CANDIDATES = 2000

const DECAY = Math.LN2 / HALF_LIFE_DAYS

/**
 * Pontos de cada coisa que a figurinha recebe. Enviar para o WhatsApp é o objetivo do site: pesa mais (como o "envio"
 * no Instagram). Pular conta contra.
 */
export const POINTS = { send: 4, pack: 3, tasteReaction: 2, reaction: 1, comment: 2, complete: 1, play: 0.3, skip: -0.5 }

/**
 * Recalcula a nota de todas as figurinhas públicas, se a última tem mais de REFRESH_MINUTES. Uma instância só faz
 * por vez: quem consegue mudar a data do ranking_state é quem calcula. Erro aqui nunca quebra o feed.
 */
export async function maybeRefreshScores() {
  const sql = getSql()
  if (!sql) return
  try {
    const claimed = (await sql`
      UPDATE ranking_state SET "refreshedAt" = now()
      WHERE id = 1 AND "refreshedAt" < now() - make_interval(mins => ${REFRESH_MINUTES})
      RETURNING id
    `) as { id: number }[]
    if (claimed.length === 0) return
    await refreshScores(sql)
  } catch (error) {
    console.error("refresh scores failed", safeErrorMessage(error))
  }
}

/**
 * A nota: (pontos + média do site × PRIOR_EXPOSURE) / (aparições + PRIOR_EXPOSURE), com os pontos e as aparições
 * perdendo metade do peso a cada HALF_LIFE_DAYS. Assim uma figurinha com 1 envio em 1 aparição não passa na frente
 * de uma com 50 envios em 200, e a sem dados fica na média. A tendência (trend) soma só os pontos dos últimos 3 dias,
 * com meia-vida de 1 dia: o que está em alta agora.
 */
export async function refreshScores(sql: Sql) {
  await sql`
    WITH sig AS (
      SELECT "stickerId",
        sum(impressions * exp(-${DECAY}::float8 * (CURRENT_DATE - day))) AS exposure,
        sum((${POINTS.play}::float8 * plays + ${POINTS.complete}::float8 * completes + ${POINTS.skip}::float8 * skips) * exp(-${DECAY}::float8 * (CURRENT_DATE - day))) AS points,
        sum(CASE WHEN day >= CURRENT_DATE - 2
          THEN (${POINTS.play}::float8 * plays + ${POINTS.complete}::float8 * completes + ${POINTS.skip}::float8 * skips) * exp(-0.693 * (CURRENT_DATE - day))
          ELSE 0 END) AS hot
      FROM sticker_signals_daily
      WHERE day > CURRENT_DATE - 90
      GROUP BY "stickerId"
    ),
    events AS (
      SELECT "stickerId", ${POINTS.send}::float8 AS w, "createdAt" AS at FROM sticker_sends WHERE "createdAt" > now() - interval '90 days'
      UNION ALL
      SELECT "stickerId", ${POINTS.pack}::float8, "addedAt" FROM pack_stickers WHERE "addedAt" > now() - interval '90 days'
      UNION ALL
      SELECT "stickerId", CASE WHEN reaction = ANY(${TASTE_REACTIONS}::text[]) THEN ${POINTS.tasteReaction}::float8 ELSE ${POINTS.reaction}::float8 END,
        "createdAt" FROM sticker_reactions WHERE "createdAt" > now() - interval '90 days'
      UNION ALL
      SELECT "stickerId", ${POINTS.comment}::float8, "createdAt" FROM sticker_comments
      WHERE "hiddenAt" IS NULL AND "createdAt" > now() - interval '90 days'
    ),
    ev AS (
      SELECT "stickerId",
        sum(w * exp(-${DECAY}::float8 * extract(epoch FROM now() - at) / 86400)) AS points,
        sum(CASE WHEN at > now() - interval '3 days' THEN w * exp(-0.693 * extract(epoch FROM now() - at) / 86400) ELSE 0 END) AS hot
      FROM events
      GROUP BY "stickerId"
    ),
    agg AS (
      SELECT s.id,
        coalesce(sig.exposure, 0) AS exposure,
        coalesce(sig.points, 0) + coalesce(ev.points, 0) AS points,
        coalesce(sig.hot, 0) + coalesce(ev.hot, 0) AS hot
      FROM stickers s
      LEFT JOIN sig ON sig."stickerId" = s.id
      LEFT JOIN ev ON ev."stickerId" = s.id
      WHERE NOT s."isPrivate" AND s."hiddenAt" IS NULL
    ),
    prior AS (
      -- Média de pontos por aparição, só quando já há aparições suficientes para valer.
      SELECT CASE WHEN sum(exposure) >= 200
        THEN greatest(sum(points) FILTER (WHERE exposure > 0) / sum(exposure), 0.01)
        ELSE 0.05 END AS m
      FROM agg
    ),
    saved AS (
      UPDATE ranking_state SET prior = (SELECT m FROM prior) WHERE id = 1 RETURNING prior
    )
    INSERT INTO sticker_scores ("stickerId", exposure, points, quality, trend, "updatedAt")
    SELECT agg.id, agg.exposure, agg.points,
      greatest((agg.points + prior.m * ${PRIOR_EXPOSURE}::float8) / (agg.exposure + ${PRIOR_EXPOSURE}::float8), 0.0001),
      greatest(agg.hot, 0), now()
    FROM agg CROSS JOIN prior
    ON CONFLICT ("stickerId") DO UPDATE SET
      exposure = excluded.exposure, points = excluded.points, quality = excluded.quality,
      trend = excluded.trend, "updatedAt" = excluded."updatedAt"
  `
  // Limpeza: sinais velhos e visitas de mais de um dia.
  await sql`DELETE FROM sticker_signals_daily WHERE day < CURRENT_DATE - 120`
  await sql`DELETE FROM feed_sessions WHERE "createdAt" < now() - interval '1 day'`
}

type CandidateRow = {
  id: string
  category: string | null
  userId: string | null
  house: boolean
  createdAt: string | Date
  quality: number | string
  exposure: number | string
  trend: number | string
  followed: boolean
  seen: boolean
}

export type Viewer = { userId: string | null; seen: string[]; favorites: string[] }

/** As figurinhas públicas que podem entrar no feed, com a nota e o que quem vê já fez com elas. */
export async function loadCandidates(sql: Sql, viewer: Viewer, exclude: string[]): Promise<Candidate[]> {
  const rows = (await sql`
    SELECT s.id, s.category, s."userId",
      (s."userId" IS NULL AND s."sourceUrl" IS NOT NULL) AS house,
      s."createdAt",
      coalesce(sc.quality, st.prior) AS quality,
      coalesce(sc.exposure, 0) AS exposure,
      coalesce(sc.trend, 0) AS trend,
      (${viewer.userId}::text IS NOT NULL AND s."userId" IS NOT NULL AND EXISTS (
        SELECT 1 FROM follows f WHERE f."followerId" = ${viewer.userId} AND f."followedId" = s."userId"
      )) AS followed,
      (lower(left(s.id, 8)) = ANY(${viewer.seen}::text[]) OR (${viewer.userId}::text IS NOT NULL AND EXISTS (
        SELECT 1 FROM sticker_views v WHERE v."userId" = ${viewer.userId} AND v."stickerId" = s.id
      ))) AS seen
    FROM stickers s
    LEFT JOIN sticker_scores sc ON sc."stickerId" = s.id
    CROSS JOIN ranking_state st
    WHERE st.id = 1 AND NOT s."isPrivate" AND s."hiddenAt" IS NULL
      AND s."videoUrl" NOT LIKE '%.public.blob.vercel-storage.com/%'
      AND NOT (s.id = ANY(${exclude}::text[]))
    ORDER BY coalesce(sc.quality, st.prior) DESC, s."createdAt" DESC
    LIMIT ${MAX_CANDIDATES}
  `) as CandidateRow[]
  return rows.map((row) => ({
    id: row.id,
    category: row.category,
    creator: row.userId,
    house: row.house === true,
    createdAt: new Date(row.createdAt).getTime() || 0,
    quality: Number(row.quality) || 0,
    exposure: Number(row.exposure) || 0,
    trend: Number(row.trend) || 0,
    followed: row.followed === true,
    seen: row.seen === true,
    categoryTaste: row.category && viewer.favorites.includes(row.category) ? 1 - viewer.favorites.indexOf(row.category) * 0.25 : 0,
  }))
}

/** Monta e guarda a ordem de uma visita. Devolve os ids (pode ser vazio). */
export async function buildSession(sql: Sql, session: string, viewer: Viewer, exclude: string[]): Promise<string[]> {
  const candidates = await loadCandidates(sql, viewer, exclude)
  const ids = rankFeed(candidates, session, SESSION_SIZE)
  await sql`INSERT INTO feed_sessions (id, ids) VALUES (${session}, ${ids}::text[]) ON CONFLICT (id) DO UPDATE SET ids = excluded.ids, "createdAt" = now()`
  return ids
}

export async function readSession(sql: Sql, session: string): Promise<string[] | null> {
  const rows = (await sql`SELECT ids FROM feed_sessions WHERE id = ${session}`) as { ids: string[] }[]
  return rows[0]?.ids ?? null
}
