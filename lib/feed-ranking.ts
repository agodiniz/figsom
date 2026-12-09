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

/** Nota final de uma candidata para quem vê. */
export function personalScore(candidate: Candidate, seed: string): number {
  let score = Math.max(candidate.quality, 0.0001)
  if (candidate.followed) score *= WEIGHTS.followed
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

/** Os ids na ordem do feed. `limit`: quantos guardar. */
export function rankFeed(candidates: Candidate[], seed: string, limit: number): string[] {
  return candidates
    .map((candidate) => ({ id: candidate.id, score: personalScore(candidate, seed) }))
    .sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1))
    .slice(0, limit)
    .map((item) => item.id)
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

/** Cursor do feed ranqueado: a visita (feed_sessions) e onde a próxima página começa. */
const SESSION_ID = /^[a-z0-9]{16}$/

export function encodeRankedCursor(session: string, offset: number) {
  return Buffer.from(JSON.stringify(["r", session, offset])).toString("base64url")
}

export function decodeRankedCursor(cursor: string | null | undefined): { session: string; offset: number } | null {
  if (!cursor || cursor.length > 120) return null
  try {
    const value = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"))
    if (!Array.isArray(value) || value.length !== 3 || value[0] !== "r") return null
    const [, session, offset] = value
    if (typeof session !== "string" || !SESSION_ID.test(session)) return null
    if (typeof offset !== "number" || !Number.isInteger(offset) || offset < 0 || offset > 10_000) return null
    return { session, offset }
  } catch {
    return null
  }
}

export function newSessionId() {
  return crypto.randomUUID().replaceAll("-", "").slice(0, 16)
}
