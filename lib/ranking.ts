import { cacheLife, cacheTag } from "next/cache"
import { getSql } from "@/lib/db"
import { safeErrorMessage } from "@/lib/sanitize"
import { TASTE_REACTIONS } from "@/lib/reactions"
import { SQL_ACCENTS_FROM, SQL_ACCENTS_TO } from "@/lib/categories"
import {
  applyViewer,
  EMPTY_TASTE,
  EMPTY_VIEWER_SIGNALS,
  rankFeed,
  tasteFor,
  type BaseCandidate,
  type RankMode,
  type Taste,
  type ViewerSignals,
} from "@/lib/feed-ranking"

type Sql = NonNullable<ReturnType<typeof getSql>>

/** De quanto em quanto tempo a nota das figurinhas é recalculada. */
const REFRESH_MINUTES = 30
/**
 * De quanto em quanto tempo cada instância do servidor pergunta ao banco se já está na hora de recalcular. Sem isso,
 * toda página do feed fazia um UPDATE no ranking_state só para descobrir que não era a hora.
 */
const CHECK_MINUTES = 5
/** Meia-vida dos sinais na nota (dias): o que aconteceu há 14 dias pesa metade. */
const HALF_LIFE_DAYS = 14
/** Aparições "de mentira" que toda figurinha começa tendo, com a média do site: segura quem tem pouco dado. */
const PRIOR_EXPOSURE = 20
/**
 * Figurinhas guardadas na ordem de cada visita (10 páginas). Passando disso, monta outra sem as que já foram. Era 600:
 * quase ninguém passa da terceira página, e cada visita gravava e relia 24 KB no banco.
 */
export const SESSION_SIZE = 240
/** Candidatas da lista em cache (rankingBase). */
const MAX_CANDIDATES = 2000
/** Tag da lista em cache: quem publica, esconde ou apaga figurinha chama revalidateTag com ela. */
export const RANKING_TAG = "ranking"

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
let nextCheckAt = 0

export async function maybeRefreshScores() {
  const now = Date.now()
  if (now < nextCheckAt) return
  nextCheckAt = now + CHECK_MINUTES * 60_000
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
    -- Só regrava a nota que mudou de verdade (mais de 1%): o decaimento mexe em todas um pouquinho a cada rodada, e
    -- regravar as 2.000 linhas a cada 10 minutos dava mais de um milhão de updates por mês.
    WHERE abs(sticker_scores.quality - excluded.quality) > 0.01 * greatest(abs(excluded.quality), 0.0001)
      OR abs(sticker_scores.trend - excluded.trend) > greatest(0.01 * abs(excluded.trend), 0.01)
      OR abs(sticker_scores.exposure - excluded.exposure) > greatest(0.01 * abs(excluded.exposure), 0.5)
  `
  // Limpeza: sinais velhos e visitas de mais de um dia.
  await sql`DELETE FROM sticker_signals_daily WHERE day < CURRENT_DATE - 120`
  await sql`DELETE FROM feed_sessions WHERE "createdAt" < now() - interval '1 day'`
}

export type Viewer = { userId: string | null; seen: string[] }

/**
 * O gosto da conta nos últimos 90 dias: cada figurinha que ela enviou (3), salvou num pacote (2), reagiu com amei,
 * kkkk, brabo ou uau (2), comentou (1) ou ouviu até o fim (1) soma esses pontos à categoria, a quem fez e às #tags
 * dela. E a vizinhança: as figurinhas que quem mandou as mesmas que ela também mandou ("quem mandou X também mandou
 * Y"), contando as pessoas. Sem conta, nada.
 */
export async function loadTaste(sql: Sql, userId: string | null): Promise<Taste> {
  if (!userId) return EMPTY_TASTE
  const [profile, neighbors] = await Promise.all([
    sql`
      WITH mine AS (
        SELECT "stickerId", 3.0::float8 AS w FROM sticker_sends WHERE "userId" = ${userId} AND "createdAt" > now() - interval '90 days'
        UNION ALL
        SELECT ps."stickerId", 2.0 FROM pack_stickers ps JOIN packs p ON p.id = ps."packId"
        WHERE p."userId" = ${userId} AND ps."addedAt" > now() - interval '90 days'
        UNION ALL
        SELECT "stickerId", 2.0 FROM sticker_reactions
        WHERE "userId" = ${userId} AND reaction = ANY(${TASTE_REACTIONS}::text[]) AND "createdAt" > now() - interval '90 days'
        UNION ALL
        SELECT "stickerId", 1.0 FROM sticker_comments WHERE "userId" = ${userId} AND "createdAt" > now() - interval '90 days'
        UNION ALL
        SELECT "stickerId", 1.0 FROM sticker_views WHERE "userId" = ${userId} AND completed AND "seenAt" > now() - interval '90 days'
      ),
      liked AS (
        SELECT s.id, s.category, s."userId", s.title, sum(mine.w) AS w
        FROM mine JOIN stickers s ON s.id = mine."stickerId"
        GROUP BY s.id
      )
      SELECT 'categoria' AS kind, category AS key, sum(w) AS w FROM liked
      WHERE category IS NOT NULL AND category <> 'outros' GROUP BY category
      UNION ALL
      SELECT 'criador', "userId", sum(w) FROM liked WHERE "userId" IS NOT NULL AND "userId" <> ${userId} GROUP BY "userId"
      UNION ALL
      SELECT 'tag', m[1], sum(liked.w)
      FROM liked, regexp_matches(translate(lower(coalesce(liked.title, '')), ${SQL_ACCENTS_FROM}, ${SQL_ACCENTS_TO}), '#([a-z0-9_]{2,40})', 'g') AS m
      WHERE liked.title LIKE '%#%'
      GROUP BY m[1]
    `,
    sql`
      SELECT other."stickerId" AS key, count(DISTINCT other."userId") AS w
      FROM sticker_sends mine
      JOIN sticker_sends peer ON peer."stickerId" = mine."stickerId" AND peer."userId" IS NOT NULL AND peer."userId" <> ${userId}
      JOIN sticker_sends other ON other."userId" = peer."userId" AND other."stickerId" <> mine."stickerId"
      WHERE mine."userId" = ${userId} AND mine."createdAt" > now() - interval '90 days'
        AND other."createdAt" > now() - interval '90 days'
      GROUP BY other."stickerId"
      ORDER BY w DESC
      LIMIT 300
    `,
  ])
  const taste: Taste = { categories: new Map(), creators: new Map(), tags: new Map(), neighbors: new Map() }
  for (const row of profile as { kind: string; key: string; w: number | string }[]) {
    const map = row.kind === "categoria" ? taste.categories : row.kind === "criador" ? taste.creators : taste.tags
    map.set(row.key, Number(row.w) || 0)
  }
  for (const row of neighbors as { key: string; w: number | string }[]) taste.neighbors.set(row.key, Number(row.w) || 0)
  return taste
}

type BaseRow = [string, string | null, string | null, boolean, number | string, number, number, number, string[] | null]

/**
 * As figurinhas públicas que podem entrar no feed, com a nota, sem nada de quem vê. Fica no cache compartilhado da
 * Vercel ("use cache: remote") por até 15 minutos, junto com a frequência do recálculo das notas: antes, cada visita
 * lia essas ~2.000 linhas do banco (uns 450 KB) e isso era quase toda a transferência do Neon. Vem como uma linha só,
 * em arrays sem nome de coluna, para pesar menos quando o cache renova.
 */
export async function rankingBase(): Promise<BaseCandidate[]> {
  "use cache: remote"
  cacheLife({ stale: 300, revalidate: 900, expire: 3600 })
  cacheTag(RANKING_TAG)
  const sql = getSql()
  if (!sql) return []
  const rows = (await sql`
    SELECT coalesce(json_agg(json_build_array(
      c.id, c.category, c."userId", c.house, c.created, c.quality, c.exposure, c.trend, c.tags
    ) ORDER BY c.quality DESC, c.created DESC), '[]'::json) AS list
    FROM (
      SELECT s.id, s.category, s."userId",
        (s."userId" IS NULL AND s."sourceUrl" IS NOT NULL) AS house,
        (extract(epoch FROM s."createdAt") * 1000)::bigint AS created,
        round(coalesce(sc.quality, st.prior)::numeric, 6)::float8 AS quality,
        round(coalesce(sc.exposure, 0)::numeric, 2)::float8 AS exposure,
        round(coalesce(sc.trend, 0)::numeric, 3)::float8 AS trend,
        CASE WHEN s.title LIKE '%#%' THEN ARRAY(
          SELECT DISTINCT m[1] FROM regexp_matches(translate(lower(s.title), ${SQL_ACCENTS_FROM}, ${SQL_ACCENTS_TO}), '#([a-z0-9_]{2,40})', 'g') AS m
        ) END AS tags
      FROM stickers s
      LEFT JOIN sticker_scores sc ON sc."stickerId" = s.id
      CROSS JOIN ranking_state st
      WHERE st.id = 1 AND NOT s."isPrivate" AND s."hiddenAt" IS NULL
        AND s."videoUrl" NOT LIKE '%.public.blob.vercel-storage.com/%'
      ORDER BY coalesce(sc.quality, st.prior) DESC, s."createdAt" DESC
      LIMIT ${MAX_CANDIDATES}
    ) AS c
  `) as { list: BaseRow[] }[]
  return (rows[0]?.list ?? []).map(([id, category, creator, house, created, quality, exposure, trend, tags]) => ({
    id,
    category,
    creator,
    house: house === true,
    createdAt: Number(created) || 0,
    quality: Number(quality) || 0,
    exposure: Number(exposure) || 0,
    trend: Number(trend) || 0,
    tags: tags ?? [],
  }))
}

/** O que a conta já fez: quem segue, as que viu, pulou e mandou. Só ids, numa consulta. Sem conta, nada. */
export async function loadViewerSignals(sql: Sql, userId: string | null): Promise<ViewerSignals> {
  if (!userId) return EMPTY_VIEWER_SIGNALS
  const rows = (await sql`
    SELECT
      coalesce((SELECT array_agg("followedId") FROM follows WHERE "followerId" = ${userId}), '{}') AS followed,
      coalesce((SELECT array_agg("stickerId") FROM sticker_views WHERE "userId" = ${userId}), '{}') AS viewed,
      coalesce((SELECT array_agg("stickerId") FROM sticker_views WHERE "userId" = ${userId} AND skipped), '{}') AS skipped,
      coalesce((SELECT array_agg(DISTINCT "stickerId") FROM sticker_sends WHERE "userId" = ${userId}), '{}') AS sent
  `) as ViewerSignals[]
  return rows[0] ?? EMPTY_VIEWER_SIGNALS
}

/**
 * Monta e guarda a ordem de uma visita. Devolve os ids (pode ser vazio). Para quem não tem conta, o banco só recebe
 * o INSERT da visita: a lista vem do cache e as vistas vêm do cookie.
 */
export async function buildSession(
  sql: Sql,
  session: string,
  viewer: Viewer,
  exclude: string[],
  mode: RankMode = "feed",
): Promise<string[]> {
  const [taste, base, signals] = await Promise.all([
    loadTaste(sql, viewer.userId),
    rankingBase(),
    loadViewerSignals(sql, viewer.userId),
  ])
  const candidates = applyViewer(base, viewer, signals, exclude).map((candidate) => ({
    ...candidate,
    ...tasteFor(taste, candidate),
  }))
  const ids = rankFeed(candidates, session, SESSION_SIZE, { mode })
  await sql`INSERT INTO feed_sessions (id, ids) VALUES (${session}, ${ids}::text[]) ON CONFLICT (id) DO UPDATE SET ids = excluded.ids, "createdAt" = now()`
  return ids
}

export async function readSession(sql: Sql, session: string): Promise<string[] | null> {
  const rows = (await sql`SELECT ids FROM feed_sessions WHERE id = ${session}`) as { ids: string[] }[]
  return rows[0]?.ids ?? null
}

/**
 * Ordem dos atalhos de categoria do Explorar: primeiro as que a conta mais curte (loadTaste), depois as que mais
 * renderam nos últimos dias no site. "Outros" fica de fora.
 */
export async function exploreCategories(userId: string | null): Promise<string[]> {
  const sql = getSql()
  if (!sql) return []
  try {
    return await categoryOrder(sql, userId)
  } catch (error) {
    console.error("explore categories failed", safeErrorMessage(error))
    return []
  }
}

async function categoryOrder(sql: Sql, userId: string | null): Promise<string[]> {
  const [taste, trending] = await Promise.all([loadTaste(sql, userId), trendingCategories()])
  const liked = [...taste.categories].filter(([category]) => category !== "outros").sort((a, b) => b[1] - a[1]).map(([category]) => category)
  return [...new Set([...liked, ...trending])]
}

/** As categorias que mais renderam no site: iguais para todo mundo, no cache compartilhado junto com as notas. */
async function trendingCategories(): Promise<string[]> {
  "use cache: remote"
  cacheLife({ stale: 300, revalidate: 900, expire: 3600 })
  cacheTag(RANKING_TAG)
  const sql = getSql()
  if (!sql) return []
  const rows = (await sql`
    SELECT s.category, sum(sc.trend) + sum(sc.points) * 0.01 AS w
    FROM sticker_scores sc JOIN stickers s ON s.id = sc."stickerId"
    WHERE s.category IS NOT NULL AND s.category <> 'outros' AND NOT s."isPrivate" AND s."hiddenAt" IS NULL
    GROUP BY s.category
    ORDER BY w DESC
  `) as { category: string }[]
  return rows.map((row) => row.category)
}
