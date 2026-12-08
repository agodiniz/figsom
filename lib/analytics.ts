"use client"

import posthog from "posthog-js"

export { ageRange, analyticsPath, videoOrigin } from "@/lib/analytics-shared"

/**
 * Eventos do funil no PostHog, do lado do navegador (os do servidor estão em lib/analytics-server.ts e os do bot em
 * bot/src/analytics.ts). Os nomes são os da estratégia de monetização: mudar um nome quebra a comparação com a base.
 */
export type ClientEvent =
  | "figurinha_criada"
  | "figurinha_falhou"
  | "mp4_baixado"
  | "bot_pedido_aberto"
  | "criar_aberto"
  | "link_enviado"
  | "link_falhou"
  | "link_creditos_do_bot_aberto"
  | "creditos_visitado"
  | "cadastro_iniciado"
  | "cadastro_idade_barrada"
  | "login_iniciado"
  | "pacote_escolhido"
  | "convite_copiado"
  | "convite_enviado_whatsapp"
  | "convite_compartilhado"
  | "pacote_compartilhado"
  | "oferta_creditos_mostrada"
  | "oferta_creditos_clicada"
  | "oferta_creditos_ignorada"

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
