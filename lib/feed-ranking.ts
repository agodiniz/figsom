/**
 * A ordem do feed, sem banco: recebe as candidatas com a nota de cada uma (lib/ranking.ts) e devolve os ids na ordem
 * em que vão aparecer. Fica separado para os testes e para o servidor montar a lista inteira de uma vez.
 *
 * Como o TikTok e o Instagram: cada figurinha tem uma nota de qualidade (o que ela rende quando aparece: envios,
 * pacotes, reações, comentários, áudio ouvido até o fim, menos os pulos), multiplicada pelo gosto de quem vê. Um
 * pouco de sorte (a semente da visita) faz cada visita sair diferente.
 */

/** Uma figurinha que pode entrar no feed, com o que o servidor sabe dela e de quem vê. */
export type Candidate = {
  id: string
  category: string | null
  /** Conta de quem fez (null nas do coletor e nas feitas sem conta). */
  creator: string | null
  /** Do perfil da casa (publicada pelo coletor). */
  house: boolean
  /** Publicada em (ms). */
  createdAt: number
  /** Nota suavizada (sticker_scores.quality). */
  quality: number
  /** Aparições recentes, com decaimento (sticker_scores.exposure). */
  exposure: number
  /** O que rendeu nos últimos dias (sticker_scores.trend). */
  trend: number
  /** Quem vê segue quem fez. */
  followed: boolean
  /** Quem vê já viu (cookie do aparelho ou sticker_views da conta). */
  seen: boolean
  /** #tags do nome, sem acento. */
  tags?: string[]
  /** Gosto de quem vê pela categoria: 0 a 1. */
  categoryTaste: number
  /** Gosto de quem vê por quem fez (enviou, salvou, reagiu, ouviu até o fim outras dela): 0 a 1. */
  creatorTaste?: number
  /** Gosto de quem vê pelas #tags do nome: 0 a 1. */
  tagTaste?: number
  /** Quem mandou o que quem vê mandou também mandou esta ("vizinha"): 0 a 1. */
  neighbor?: number
  /** É de quem vê. */
  mine?: boolean
  /** Quem vê já mandou para o WhatsApp (já tem). */
  sent?: boolean
  /** Quem vê passou direto por ela. */
  skipped?: boolean
}

/** Pesos do gosto de quem vê, multiplicando a nota. */
export const WEIGHTS = {
  followed: 1.6,
  categoryTaste: 1,
  creatorTaste: 0.8,
  tagTaste: 0.6,
  neighbor: 1,
  seen: 0.1,
  mine: 0.2,
  sent: 0.15,
  skipped: 0.3,
  /** A sorte da visita: a nota é multiplicada por um número entre 1 - noise e 1 + noise. */
  noise: 0.25,
}

/** Número de 0 a 1 que só depende da semente e do id: a mesma visita sempre sorteia igual. */
export function seededRandom(seed: string, id: string): number {
  // FNV-1a de 32 bits, bom o bastante para embaralhar.
  let hash = 0x811c9dc5
  const text = `${seed}:${id}`
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0) / 0x1_0000_0000
}

/**
 * Onde a ordem vai aparecer: `feed` ("Para você" e a home: o gosto de quem vê pesa mais) ou `explorar` (o mosaico do
 * Explorar, como o do Instagram: o que está em alta pesa mais, quem você segue pesa menos e há mais lote de teste).
 */
export const RANK_MODES = ["feed", "explorar"] as const
export type RankMode = (typeof RANK_MODES)[number]

const MODE_WEIGHTS: Record<RankMode, { trend: number; followed: number; exploreEvery: number }> = {
  feed: { trend: 0.5, followed: WEIGHTS.followed, exploreEvery: 5 },
  explorar: { trend: 1.5, followed: 1.2, exploreEvery: 4 },
}

/** Tendência de 0 a 1: 2 pontos recentes já valem metade. */
export function trendLevel(trend: number) {
  return trend > 0 ? trend / (trend + 2) : 0
}

/** Nota final de uma candidata para quem vê. */
export function personalScore(candidate: Candidate, seed: string, mode: RankMode = "feed"): number {
  const weights = MODE_WEIGHTS[mode]
  let score = Math.max(candidate.quality, 0.0001)
  score *= 1 + weights.trend * trendLevel(candidate.trend)
  if (candidate.followed) score *= weights.followed
  score *= 1 + WEIGHTS.categoryTaste * clamp01(candidate.categoryTaste)
  score *= 1 + WEIGHTS.creatorTaste * clamp01(candidate.creatorTaste ?? 0)
  score *= 1 + WEIGHTS.tagTaste * clamp01(candidate.tagTaste ?? 0)
  score *= 1 + WEIGHTS.neighbor * clamp01(candidate.neighbor ?? 0)
  if (candidate.seen) score *= WEIGHTS.seen
  if (candidate.mine) score *= WEIGHTS.mine
  if (candidate.sent) score *= WEIGHTS.sent
  if (candidate.skipped) score *= WEIGHTS.skipped
  const luck = 1 - WEIGHTS.noise + 2 * WEIGHTS.noise * seededRandom(seed, candidate.id)
  return score * luck
}

/**
 * Lote de teste, como o do TikTok: figurinha nova (até `maxAgeDays`) que ainda apareceu pouco (menos de
 * `maxExposure` aparições) ganha uma posição a cada `every`, para juntar dados e mostrar se merece subir. Sem isso,
 * a nota de quem já é popular empurraria as novas para o fim para sempre.
 */
export const EXPLORE = { every: 5, first: 2, maxExposure: 30, maxAgeDays: 30 }

const DAY_MS = 24 * 60 * 60 * 1000

export function isExplorable(candidate: Candidate, now: number, maxAgeDays = EXPLORE.maxAgeDays) {
  return (
    candidate.exposure < EXPLORE.maxExposure &&
    !candidate.seen &&
    !candidate.mine &&
    !candidate.sent &&
    now - candidate.createdAt < maxAgeDays * DAY_MS
  )
}

/**
 * Ordem do lote de teste: o gosto de quem vê e a sorte decidem (a nota ainda não diz nada), e quem apareceu menos
 * vem antes.
 */
export function exploreScore(candidate: Candidate, seed: string, mode: RankMode = "feed") {
  const untested = 1.5 - Math.min(candidate.exposure, EXPLORE.maxExposure) / EXPLORE.maxExposure
  return personalScore({ ...candidate, quality: 1 }, `${seed}:teste`, mode) * untested
}

export type RankOptions = {
  /** Agora (ms), para a idade das figurinhas. */
  now?: number
  /** Feed ou Explorar (MODE_WEIGHTS). */
  mode?: RankMode
  /** Uma posição de teste a cada quantas (0 desliga). Sem isso, a do modo. */
  exploreEvery?: number
  /** false: sem a regra de variedade (para os testes). */
  diversify?: boolean
}

/** Os ids na ordem do feed: a nota pessoal, com uma posição do lote de teste a cada EXPLORE.every. */
export function rankFeed(candidates: Candidate[], seed: string, limit: number, options: RankOptions = {}): string[] {
  const now = options.now ?? Date.now()
  const mode = options.mode ?? "feed"
  const every = options.exploreEvery ?? MODE_WEIGHTS[mode].exploreEvery
  const byScore = sortByScore(candidates, (candidate) => personalScore(candidate, seed, mode))
  const tests =
    every > 0 ? sortByScore(candidates.filter((candidate) => isExplorable(candidate, now)), (c) => exploreScore(c, seed, mode)) : []
  const used = new Set<string>()
  const picked: Candidate[] = []
  let main = 0
  let test = 0
  const next = (list: Candidate[], index: number) => {
    while (index < list.length && used.has(list[index].id)) index += 1
    return index
  }
  while (picked.length < limit) {
    main = next(byScore, main)
    test = next(tests, test)
    const testSlot = every > 0 && picked.length % every === EXPLORE.first % every
    let pick: Candidate | undefined
    if (testSlot && test < tests.length) pick = tests[test++]
    else if (main < byScore.length) pick = byScore[main++]
    else if (test < tests.length) pick = tests[test++]
    if (!pick) break
    used.add(pick.id)
    picked.push(pick)
  }
  return (options.diversify === false ? picked : diversify(picked)).map((candidate) => candidate.id)
}

/**
 * Variedade, como no TikTok e no Reels: olhando as próximas DIVERSITY.window da fila, escolhe a primeira que não
 * repete quem fez nas últimas `creatorGap`, não faz `categoryRun` + 1 da mesma categoria seguidas e não passa de
 * `houseRun` do perfil da casa seguidas. Nenhuma serve: solta a regra da casa e depois todas (a primeira da fila).
 */
export const DIVERSITY = { window: 15, creatorGap: 3, categoryRun: 2, houseRun: 3 }

export function diversify(ordered: Candidate[]): Candidate[] {
  const queue = [...ordered]
  const out: Candidate[] = []
  const fits = (candidate: Candidate, strictHouse: boolean) => {
    if (candidate.creator && out.slice(-DIVERSITY.creatorGap).some((item) => item.creator === candidate.creator)) return false
    const lastCategories = out.slice(-DIVERSITY.categoryRun)
    if (
      candidate.category &&
      lastCategories.length === DIVERSITY.categoryRun &&
      lastCategories.every((item) => item.category === candidate.category)
    ) {
      return false
    }
    const lastHouse = out.slice(-DIVERSITY.houseRun)
    if (strictHouse && candidate.house && lastHouse.length === DIVERSITY.houseRun && lastHouse.every((item) => item.house)) return false
    return true
  }
  while (queue.length > 0) {
    const window = queue.slice(0, DIVERSITY.window)
    let index = window.findIndex((candidate) => fits(candidate, true))
    if (index < 0) index = window.findIndex((candidate) => fits(candidate, false))
    if (index < 0) index = 0
    out.push(queue.splice(index, 1)[0])
  }
  return out
}

function sortByScore(candidates: Candidate[], score: (candidate: Candidate) => number) {
  return candidates
    .map((candidate) => ({ candidate, score: score(candidate) }))
    .sort((a, b) => b.score - a.score || (a.candidate.id < b.candidate.id ? -1 : 1))
    .map((item) => item.candidate)
}

/** O gosto de quem vê, montado das figurinhas que ela enviou, salvou, reagiu, comentou ou ouviu até o fim. */
export type Taste = {
  categories: Map<string, number>
  creators: Map<string, number>
  tags: Map<string, number>
  neighbors: Map<string, number>
}

export const EMPTY_TASTE: Taste = { categories: new Map(), creators: new Map(), tags: new Map(), neighbors: new Map() }

/**
 * Gosto de 0 a 1 de uma candidata, por categoria, criador, #tags e vizinhança. A categoria é relativa à preferida
 * (a preferida vale 1); criador, tag e vizinha saturam em `full` pontos.
 */
export function tasteFor(taste: Taste, item: { id: string; category: string | null; creator: string | null; tags?: string[] }) {
  const topCategory = Math.max(0, ...taste.categories.values())
  const category = item.category && topCategory > 0 ? (taste.categories.get(item.category) ?? 0) / topCategory : 0
  const creator = item.creator ? Math.min(1, (taste.creators.get(item.creator) ?? 0) / 6) : 0
  const tag = Math.min(1, Math.max(0, ...(item.tags ?? []).map((name) => taste.tags.get(name) ?? 0)) / 4)
  const neighbor = Math.min(1, (taste.neighbors.get(item.id) ?? 0) / 3)
  return { categoryTaste: category, creatorTaste: creator, tagTaste: tag, neighbor }
}

function clamp01(value: number) {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0
}

/** O que o navegador conta de cada figurinha (sticker_signals_daily). */
export const SIGNAL_KINDS = ["impressao", "play", "completo", "pulo"] as const
export type SignalKind = (typeof SIGNAL_KINDS)[number]

/** Sinais por pedido: o navegador junta os de alguns segundos. */
export const MAX_SIGNALS = 50

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type SignalCounts = { impressions: number; plays: number; completes: number; skips: number }

/**
 * Sinais que vieram no pedido, conferidos e somados por figurinha. Cada tipo conta uma vez por figurinha por pedido.
 * null: pedido fora do formato.
 */
export function parseSignals(value: unknown): Map<string, SignalCounts> | null {
  const list = (value as { sinais?: unknown } | null)?.sinais
  if (!Array.isArray(list) || list.length === 0 || list.length > MAX_SIGNALS) return null
  const counts = new Map<string, SignalCounts>()
  const done = new Set<string>()
  for (const item of list) {
    const { id, tipo } = (item ?? {}) as { id?: unknown; tipo?: unknown }
    if (typeof id !== "string" || !UUID.test(id)) continue
    if (!SIGNAL_KINDS.some((kind) => kind === tipo)) continue
    const key = `${id.toLowerCase()}:${tipo}`
    if (done.has(key)) continue
    done.add(key)
    const row = counts.get(id) ?? { impressions: 0, plays: 0, completes: 0, skips: 0 }
    if (tipo === "impressao") row.impressions += 1
    else if (tipo === "play") row.plays += 1
    else if (tipo === "completo") row.completes += 1
    else row.skips += 1
    counts.set(id, row)
  }
  return counts
}

/** Passou direto: saiu da tela em menos que isso, sem ouvir nem 1 s de áudio. */
export const SKIP_SECONDS = 3

/**
 * O sinal que um evento do feed vira, ou null. `vista` = apareceu; `audio_tocado` = play; `tempo` = ouviu até o fim
 * ou passou direto.
 */
export function signalFromEvent(event: string, extras: Record<string, unknown> | undefined): SignalKind | null {
  if (event === "feed_figurinha_vista") return "impressao"
  if (event === "feed_audio_tocado") return "play"
  if (event !== "feed_figurinha_tempo") return null
  if (extras?.audio_completo === true) return "completo"
  const visible = Number(extras?.segundos_visivel)
  const audio = Number(extras?.segundos_audio)
  if (Number.isFinite(visible) && visible < SKIP_SECONDS && !(audio >= 1)) return "pulo"
  return null
}

/**
 * A parte da candidata que não depende de quem vê: o servidor guarda a lista inteira em cache (lib/ranking.ts) e só
 * junta o que é de quem vê (applyViewer). Assim a visita não lê as ~2.000 figurinhas do banco.
 */
export type BaseCandidate = Pick<Candidate, "id" | "category" | "creator" | "house" | "createdAt" | "quality" | "exposure" | "trend" | "tags">

/** O que o banco sabe de quem vê (só com conta): quem segue, o que já viu, pulou e mandou. */
export type ViewerSignals = { followed: string[]; viewed: string[]; skipped: string[]; sent: string[] }

export const EMPTY_VIEWER_SIGNALS: ViewerSignals = { followed: [], viewed: [], skipped: [], sent: [] }

/**
 * Candidatas de quem vê: a lista do cache sem as `exclude`, marcando seguidas, vistas (cookie do aparelho, com os 8
 * primeiros caracteres do id, ou sticker_views da conta), puladas, enviadas e as da própria conta.
 */
export function applyViewer(
  base: BaseCandidate[],
  viewer: { userId: string | null; seen: string[] },
  signals: ViewerSignals,
  exclude: string[] = [],
): Candidate[] {
  const excluded = new Set(exclude)
  const seenPrefixes = new Set(viewer.seen.map((item) => item.toLowerCase()))
  const followed = new Set(signals.followed)
  const viewed = new Set(signals.viewed)
  const skipped = new Set(signals.skipped)
  const sent = new Set(signals.sent)
  const out: Candidate[] = []
  for (const item of base) {
    if (excluded.has(item.id)) continue
    out.push({
      ...item,
      followed: item.creator !== null && followed.has(item.creator),
      seen: seenPrefixes.has(item.id.slice(0, 8).toLowerCase()) || viewed.has(item.id),
      skipped: skipped.has(item.id),
      sent: sent.has(item.id),
      mine: viewer.userId !== null && item.creator === viewer.userId,
      categoryTaste: 0,
    })
  }
  return out
}

/** Cursor do feed ranqueado: a visita (feed_sessions) e onde a próxima página começa. */
const SESSION_ID = /^[a-z0-9]{16}$/

export function encodeRankedCursor(session: string, offset: number, mode: RankMode = "feed") {
  return Buffer.from(JSON.stringify([mode === "explorar" ? "e" : "r", session, offset])).toString("base64url")
}

export function decodeRankedCursor(
  cursor: string | null | undefined,
): { session: string; offset: number; mode: RankMode } | null {
  if (!cursor || cursor.length > 120) return null
  try {
    const value = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"))
    if (!Array.isArray(value) || value.length !== 3 || (value[0] !== "r" && value[0] !== "e")) return null
    const [kind, session, offset] = value
    if (typeof session !== "string" || !SESSION_ID.test(session)) return null
    if (typeof offset !== "number" || !Number.isInteger(offset) || offset < 0 || offset > 10_000) return null
    return { session, offset, mode: kind === "e" ? "explorar" : "feed" }
  } catch {
    return null
  }
}

export function newSessionId() {
  return crypto.randomUUID().replaceAll("-", "").slice(0, 16)
}
