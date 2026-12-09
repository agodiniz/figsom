/**
 * Regras dos eventos do feed no PostHog, sem o PostHog: o navegador (lib/analytics.ts), o servidor
 * (lib/analytics-server.ts) e os testes importam daqui. Catálogo em docs/eventos-posthog.md, seção Feed.
 *
 * Nenhum evento leva texto de comentário, de denúncia ou de busca: só ids, tamanhos e categorias.
 */

/**
 * Onde a figurinha estava: `mosaico` (grade do /feed), `assistir` (modo Assistir aberto da grade), `previa` (toque
 * longo), `pagina_figurinha` (/feed/<id>, o link compartilhado), e as listas que abrem o mesmo modo Assistir:
 * `home`, `pacote`, `minhas` ("Minhas figurinhas"), `perfil` (/perfil/<apelido>), `seguindo` (aba "Seguindo" do feed)
 * e `para_voce` (aba "Para você" do feed: quem a conta segue e as sugestões). O `mosaico` agora é o /explorar.
 * `outra`: fora dessas (o card antigo da galeria).
 */
export const FEED_SURFACES = ["mosaico", "assistir", "previa", "pagina_figurinha", "home", "pacote", "minhas", "perfil", "seguindo", "para_voce", "outra"] as const
export type FeedSurface = (typeof FEED_SURFACES)[number]

/** Como a reação foi feita: toque no botão, segurar e escolher, ou toque duplo no vídeo. */
export const REACTION_VIAS = ["botao", "segurar", "duplo_toque"] as const
export type ReactionVia = (typeof REACTION_VIAS)[number]

/** Onde a figurinha está na tela: superfície e posição na lista (1 = a primeira). */
export type FeedSpot = { superficie: FeedSurface; posicao: number | null }

/** O que o navegador manda junto do pedido, para o evento do servidor sair com o mesmo contexto. */
export type FeedRequestContext = FeedSpot & { via?: ReactionVia; ph?: string }

/**
 * Figurinha como o evento precisa: id, categoria, chave do criador, se é de quem vê e quem fez (perfil público, o
 * perfil da casa ou ninguém), para separar "de quem segue" de "sugestão" no Para você.
 */
export type FeedStickerLike = {
  id: string
  category: string | null
  author?: string | null
  isMine?: boolean
  creator?: { house?: boolean; following?: boolean } | null
}

/**
 * Quem fez: `casa` (publicada pelo coletor, o perfil figurinhascomaudio.app), `perfil` (conta com perfil público) ou
 * `anonimo` (conta sem perfil, ou feita sem conta).
 */
export const AUTHOR_KINDS = ["casa", "perfil", "anonimo"] as const
export type AuthorKind = (typeof AUTHOR_KINDS)[number]

export function authorKind(creator: FeedStickerLike["creator"]): AuthorKind {
  if (!creator) return "anonimo"
  return creator.house ? "casa" : "perfil"
}

type Properties = Record<string, string | number | boolean | null>

/** Propriedades comuns de todo evento de uma figurinha do feed. */
export function feedStickerProps(sticker: FeedStickerLike, spot: FeedSpot | null): Properties {
  return {
    figurinha_id: sticker.id,
    autor_id: sticker.author ?? null,
    categoria: sticker.category ?? null,
    eh_autor: Boolean(sticker.isMine),
    autor_tipo: authorKind(sticker.creator),
    segue_autor: Boolean(sticker.creator && !sticker.creator.house && sticker.creator.following),
    superficie: spot?.superficie ?? "outra",
    posicao: spot?.posicao ?? null,
  }
}

function isSurface(value: unknown): value is FeedSurface {
  return FEED_SURFACES.some((surface) => surface === value)
}

function isVia(value: unknown): value is ReactionVia {
  return REACTION_VIAS.some((via) => via === value)
}

/**
 * Contexto que veio no corpo do pedido (`contexto`), conferido: superfície e via só das listas acima, posição inteira
 * de 1 a 10.000 e `ph` (id anônimo do PostHog do navegador) curto e sem espaço. O que não passa vira null.
 */
export function parseFeedContext(value: unknown): { superficie: FeedSurface; posicao: number | null; via: ReactionVia | null; ph: string | null } {
  const input = value && typeof value === "object" ? (value as Record<string, unknown>) : {}
  const position = typeof input.posicao === "number" && Number.isInteger(input.posicao) ? input.posicao : null
  const ph = typeof input.ph === "string" && /^[\w.:$-]{1,200}$/.test(input.ph) ? input.ph : null
  return {
    superficie: isSurface(input.superficie) ? input.superficie : "outra",
    posicao: position !== null && position >= 1 && position <= 10_000 ? position : null,
    via: isVia(input.via) ? input.via : null,
    ph,
  }
}

/** Tempo na tela para a figurinha contar como vista (com ao menos 50% visível, no mosaico). */
export const FEED_VIEW_AFTER_MS = 1000

/** Tempo mínimo na tela para mandar o feed_figurinha_tempo: passar direto rolando não conta. */
export const FEED_TIME_MIN_SECONDS = 1

/** A cada quantas posições novas sai um feed_rolado. */
export const FEED_DEPTH_STEP = 10

/**
 * A rolagem chegou a uma nova faixa de FEED_DEPTH_STEP? Devolve a profundidade a mandar (10, 20...) ou null.
 * `deepest`: a maior posição já mandada nesta superfície.
 */
export function depthMilestone(deepest: number, position: number): number | null {
  const reached = Math.floor(position / FEED_DEPTH_STEP) * FEED_DEPTH_STEP
  return reached > deepest && reached > 0 ? reached : null
}

/** Arredonda segundos para uma casa: o evento não precisa de milissegundos. */
function seconds(ms: number) {
  return Math.round(ms / 100) / 10
}

/**
 * Relógio de uma figurinha no modo Assistir: soma o tempo na tela e o tempo com som tocando, e conta as voltas do
 * loop. `finish` devolve o resumo do feed_figurinha_tempo e zera, para a próxima vez que ela voltar à tela.
 * `now` em milissegundos (performance.now()).
 */
export class WatchClock {
  private visibleMs = 0
  private audioMs = 0
  private visibleSince: number | null = null
  private audioSince: number | null = null
  private loops = 0
  private completedWithSound = false

  get visible() {
    return this.visibleSince !== null
  }

  get audible() {
    return this.audioSince !== null
  }

  show(now: number) {
    if (this.visibleSince === null) this.visibleSince = now
  }

  hide(now: number) {
    this.audio(false, now)
    if (this.visibleSince !== null) this.visibleMs += Math.max(0, now - this.visibleSince)
    this.visibleSince = null
  }

  /** Som tocando ou não. Só conta com a figurinha na tela. */
  audio(on: boolean, now: number) {
    if (on && this.visibleSince !== null) {
      if (this.audioSince === null) this.audioSince = now
      return
    }
    if (this.audioSince !== null) this.audioMs += Math.max(0, now - this.audioSince)
    this.audioSince = null
  }

  /** O vídeo deu a volta. Com som, ouviu o áudio até o fim. */
  loop(withSound: boolean) {
    this.loops += 1
    if (withSound) this.completedWithSound = true
  }

  finish(now: number) {
    this.hide(now)
    const summary = {
      segundos_visivel: seconds(this.visibleMs),
      segundos_audio: seconds(this.audioMs),
      audio_completo: this.completedWithSound,
      repeticoes: this.loops,
    }
    this.visibleMs = 0
    this.audioMs = 0
    this.loops = 0
    this.completedWithSound = false
    return summary
  }
}

/**
 * Origem de quem abriu o /feed: `compartilhamento` (link com ?ref=), `bot`, `home`, `site` (outra página daqui),
 * `externo` (outro site) ou `direto`. `appFrom`: a página do site antes desta, numa navegação sem recarregar.
 */
export function feedOpenOrigin(search: string, referrer: string, host: string, appFrom: string | null = null): string {
  const params = new URLSearchParams(search)
  if (params.get("ref") || params.get("canal")) return "compartilhamento"
  if (params.get("de") === "bot" || params.get("utm_medium") === "bot") return "bot"
  if (appFrom) return appFrom === "/" ? "home" : "site"
  if (!referrer) return "direto"
  try {
    const from = new URL(referrer)
    if (from.hostname !== host) return "externo"
    return from.pathname === "/" ? "home" : "site"
  } catch {
    return "direto"
  }
}

/** Como o modo Assistir abriu no /feed: rolando os cartões ou tocando num deles. */
export const WATCH_OPEN_VIAS = ["rolagem", "toque"] as const
export type WatchOpenVia = (typeof WATCH_OPEN_VIAS)[number]

/** Abas da busca do Explorar e de onde uma #tag foi aberta (o `de` do link). */
export const EXPLORE_TABS = ["figurinhas", "perfis", "tags"] as const
export const TAG_ORIGINS = ["busca", "figurinha", "cartao", "link"] as const
export type TagOrigin = (typeof TAG_ORIGINS)[number]

export function tagOrigin(value: string | null | undefined): TagOrigin {
  return TAG_ORIGINS.some((origin) => origin === value) ? (value as TagOrigin) : "link"
}

/** Canais do link compartilhado que o site sabe dizer: a folha do aparelho não conta qual app a pessoa escolheu. */
export const SHARE_CHANNELS = ["nativo", "copiar_link"] as const
export type ShareChannel = (typeof SHARE_CHANNELS)[number]

/** `?ref=<id>&canal=<canal>` do link compartilhado, lido quando alguém abre: null sem ref. */
export function sharedFrom(search: string): { ref: string; canal: string | null } | null {
  const params = new URLSearchParams(search)
  const ref = params.get("ref")
  if (!ref || !/^[A-Za-z0-9-]{8,64}$/.test(ref)) return null
  const canal = params.get("canal")
  return { ref, canal: SHARE_CHANNELS.some((channel) => channel === canal) ? canal : null }
}

/** Mínimo de armazenamento que `firstView` usa (sessionStorage no navegador, um Map nos testes). */
export type ViewStore = { getItem(key: string): string | null; setItem(key: string, value: string): void }

const VIEWS_KEY = "figsom:feed-vistas"
/** Vistas lembradas por sessão. Passando disso, as mais antigas saem. */
const MAX_VIEWS = 600

/**
 * Primeira vez que esta figurinha aparece nesta superfície nesta sessão do navegador? Marca e devolve true; depois,
 * false. A superfície entra na chave: ver a capa no mosaico e depois assistir são duas vistas diferentes.
 */
export function firstView(store: ViewStore | null, stickerId: string, surface: FeedSurface, memory: Set<string>): boolean {
  const key = `${surface}:${stickerId}`
  let list: string[] = []
  try {
    const parsed = JSON.parse(store?.getItem(VIEWS_KEY) ?? "[]")
    if (Array.isArray(parsed)) list = parsed.filter((item): item is string => typeof item === "string")
  } catch {
    list = []
  }
  if (memory.has(key) || list.includes(key)) {
    memory.add(key)
    return false
  }
  memory.add(key)
  list.push(key)
  try {
    store?.setItem(VIEWS_KEY, JSON.stringify(list.slice(-MAX_VIEWS)))
  } catch {
    // Sem armazenamento (modo privado antigo): vale a memória da aba.
  }
  return true
}
