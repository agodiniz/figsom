"use client"

import posthog from "posthog-js"
import { signalFromEvent } from "@/lib/feed-ranking"
import { recordSignal } from "@/lib/sticker-signals"
import {
  depthMilestone,
  feedStickerProps,
  firstView,
  type FeedRequestContext,
  type FeedSpot,
  type FeedStickerLike,
  type FeedSurface,
  type ReactionVia,
} from "@/lib/feed-analytics"

import { SIGNUP_PLACE_COOKIE } from "@/lib/analytics-shared"

export { ageRange, analyticsPath, MODEL_VERSION, videoOrigin } from "@/lib/analytics-shared"

/**
 * Guarda por 1 hora de onde abriu o pedido de cadastro, para o servidor pôr `lugar` no cadastro_concluido (o cadastro
 * por e-mail termina em outra página). Não é dado pessoal: só o nome do lugar.
 */
export function rememberSignupPlace(place: string) {
  if (!/^[a-z0-9_]{1,30}$/.test(place)) return
  try {
    document.cookie = `${SIGNUP_PLACE_COOKIE}=${place}; Path=/; Max-Age=3600; SameSite=Lax`
  } catch {
    // Sem cookie, o cadastro só vai sem lugar.
  }
}

/**
 * Eventos do funil no PostHog, do lado do navegador (os do servidor estão em lib/analytics-server.ts e os do bot em
 * bot/src/analytics.ts). Os nomes são os da estratégia de monetização: mudar um nome quebra a comparação com a base.
 */
export type ClientEvent =
  | "figurinha_criada"
  | "cartao_iniciado"
  | "cartao_previa_vista"
  | "cartao_aberto"
  | "cartao_presente_clicado"
  | "figurinha_falhou"
  | "mp4_baixado"
  | "bot_pedido_aberto"
  | "envio_retomado"
  | "criar_aberto"
  | "link_enviado"
  | "link_falhou"
  | "link_creditos_do_bot_aberto"
  | "cadastro_iniciado"
  | "cadastro_folha_aberta"
  | "cadastro_metodo"
  | "cadastro_idade_barrada"
  | "login_iniciado"
  | "convite_copiado"
  | "convite_enviado_whatsapp"
  | "convite_compartilhado"
  | "pacote_compartilhado"
  | "preco_mostrado"
  | "creditos_visitado"
  | "pacote_escolhido"
  | "oferta_creditos_mostrada"
  | "oferta_creditos_clicada"
  | "oferta_creditos_ignorada"
  | "cadastro_pedido_ao_enviar"
  | "cadastro_folha_fechada"
  | "cadastro_tela_numero_vista"
  | "cadastro_numero_invalido"
  | "cadastro_numero_trocado"
  | "cadastro_esperando_confirmacao"
  | "whatsapp_aberto"
  | "whatsapp_nao_abriu"
  | "whatsapp_codigo_copiado"
  | "whatsapp_sessao_recebida"
  | "whatsapp_sessao_nao_recebida"
  | "bot_fora_do_ar_mostrado"
  | "whatsapp_codigo_erro"
  | "whatsapp_codigo_reenviado"
  | "limite_gratis_mostrado"
  | "modal_marca_exibido"
  | "modal_marca_creditos_clicado"
  | "modal_marca_enviou_com_marca"
  | "convite_conta_mostrado"
  | "convite_conta_clicado"
  | "limite_link_atingido"
  | EditorClientEvent
  | FeedClientEvent

/** Eventos do editor v4 (components/editor/video-editor.tsx). */
export type EditorClientEvent =
  | "editor_aberto"
  | "trecho_alterado"
  | "velocidade_escolhida"
  | "zoom_alterado"
  | "capa_trocada"
  | "dados_erro"
  | "exportar_iniciado"
  | "exportar_falhou"
  | "publicacao_concluida"
  | "publicacao_falhou"
  | "editor_descartado"
  | "editor_desempenho"

/** Eventos do feed que saem do navegador (os que gravam no banco saem do servidor). docs/eventos-posthog.md, Feed. */
export type FeedClientEvent =
  | "feed_aberto"
  | "feed_figurinha_vista"
  | "feed_figurinha_tempo"
  | "feed_audio_tocado"
  | "feed_figurinha_aberta"
  | "feed_rolado"
  | "feed_comentario_aberto"
  | "feed_compartilhamento_aberto"
  | "feed_figurinha_compartilhada"
  | "feed_figurinha_salva"
  | "feed_figurinha_dessalva"
  | "feed_figurinha_baixada"
  | "feed_figurinha_usada"
  | "feed_busca_feita"
  | "feed_busca_resultado_aberto"
  | "feed_aba_trocada"
  | "feed_atualizado"
  | "feed_tag_aberta"
  | "feed_denuncia_aberta"
  | "perfil_aberto"

type Properties = Record<string, string | number | boolean | null>

/**
 * Espera o PostHog terminar de iniciar. identify() e capture() chamados antes disso se perdem: o efeito do
 * React corre no mesmo carregamento em que o init ainda espera a configuração, e o id da conta não gruda.
 */
export function whenPosthogReady(run: () => void): () => void {
  if (typeof window === "undefined" || !process.env.NEXT_PUBLIC_POSTHOG_KEY) return () => undefined
  let cancelled = false
  const fire = () => {
    if (cancelled) return
    try {
      run()
    } catch {
      // Analytics nunca pode quebrar o site.
    }
  }
  try {
    if (posthog.__loaded) {
      fire()
      return () => {
        cancelled = true
      }
    }
  } catch {
    return () => undefined
  }
  const started = Date.now()
  const timer = window.setInterval(() => {
    let loaded = false
    try {
      loaded = posthog.__loaded
    } catch {
      loaded = false
    }
    if (cancelled || loaded || Date.now() - started >= 8000) {
      window.clearInterval(timer)
      if (!cancelled && loaded) fire()
    }
  }, 100)
  return () => {
    cancelled = true
    window.clearInterval(timer)
  }
}

/**
 * Manda um evento na hora, com sendBeacon, para sobreviver a clique que abre outra página ou o WhatsApp.
 * Sem PostHog configurado (ou bloqueado), não faz nada: analytics nunca quebra o site.
 */
export function track(event: ClientEvent, properties?: Properties) {
  whenPosthogReady(() => {
    posthog.capture(event, properties, { transport: "sendBeacon", send_instantly: true })
  })
}

let currentPath: string | null = null
let previousPath: string | null = null

/** Guarda a página atual do site (AnalyticsIdentify chama a cada troca de página). */
export function noteAppPath(path: string) {
  if (path === currentPath) return
  previousPath = currentPath
  currentPath = path
}

/**
 * A página do site de onde a pessoa chegou em `here`, numa navegação sem recarregar; null quando a página carregou
 * agora (aí vale o document.referrer). Funciona antes ou depois de noteAppPath(here).
 */
export function appPathBefore(here: string): string | null {
  return currentPath !== null && currentPath !== here ? currentPath : previousPath
}

/** Evento de uma figurinha do feed, com as propriedades comuns (figurinha_id, autor_id, categoria, superficie...). */
export function trackFeed(event: FeedClientEvent, sticker: FeedStickerLike, spot: FeedSpot | null, extras?: Properties) {
  // O mesmo evento vira sinal para a nota do algoritmo (lib/ranking.ts), mesmo sem PostHog. A própria figurinha não conta.
  const signal = sticker.isMine ? null : signalFromEvent(event, extras)
  if (signal) recordSignal(sticker.id, signal)
  track(event, { ...feedStickerProps(sticker, spot), ...extras })
}

const viewedInMemory = new Set<string>()

function sessionStore() {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

/** feed_figurinha_vista, uma vez por figurinha e superfície nesta sessão do navegador. */
export function trackFeedView(sticker: FeedStickerLike, spot: FeedSpot) {
  if (firstView(sessionStore(), sticker.id, spot.superficie, viewedInMemory)) trackFeed("feed_figurinha_vista", sticker, spot)
}

const deepest = new Map<FeedSurface, number>()

/** feed_rolado a cada 10 posições novas na superfície (a maior posição alcançada nesta página). */
export function trackFeedDepth(surface: FeedSurface, position: number) {
  const reached = depthMilestone(deepest.get(surface) ?? 0, position)
  if (reached === null) return
  deepest.set(surface, reached)
  track("feed_rolado", { superficie: surface, profundidade: reached })
}

/** Zera a profundidade da superfície (o feed abriu de novo). */
export function resetFeedDepth(surface: FeedSurface) {
  deepest.delete(surface)
}

/**
 * Id anônimo do PostHog deste navegador, para ir no corpo de um pedido ao servidor. Existe mesmo sem o aceite da
 * medição (aí fica só na memória da aba, sem cookie), então é o que liga o evento do servidor à visita.
 */
export function posthogBrowserId(): string | undefined {
  try {
    return (posthog.__loaded && posthog.get_distinct_id()) || undefined
  } catch {
    return undefined
  }
}

/**
 * Contexto que vai no corpo do pedido de reagir, comentar ou denunciar, para o evento do servidor sair igual ao
 * do navegador. `ph`: o id anônimo do PostHog deste navegador, que o servidor usa quando a pessoa não tem conta.
 */
export function feedRequestContext(spot: FeedSpot | null, via?: ReactionVia): FeedRequestContext {
  const ph = posthogBrowserId()
  return { superficie: spot?.superficie ?? "outra", posicao: spot?.posicao ?? null, ...(via ? { via } : {}), ...(ph ? { ph } : {}) }
}
