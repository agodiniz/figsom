"use client"

import posthog from "posthog-js"

/**
 * Eventos do funil no PostHog, do lado do navegador (os do servidor estão em lib/analytics-server.ts e os do bot em
 * bot/src/analytics.ts). Os nomes são os da estratégia de monetização: mudar um nome quebra a comparação com a base.
 */
export type ClientEvent =
  | "figurinha_criada"
  | "mp4_baixado"
  | "link_creditos_do_bot_aberto"
  | "cadastro_iniciado"
  | "cadastro_concluido"
  | "cadastro_idade_barrada"
  | "pacote_escolhido"
  | "convite_copiado"
  | "convite_enviado_whatsapp"
  | "convite_compartilhado"
  | "pacote_compartilhado"

/** Manda um evento. Sem PostHog configurado (ou bloqueado), não faz nada: analytics nunca quebra o site. */
export function track(event: ClientEvent, properties?: Record<string, string | number | boolean | null>) {
  try {
    if (!process.env.NEXT_PUBLIC_POSTHOG_KEY) return
    posthog.capture(event, properties)
  } catch {
    // Analytics nunca pode quebrar o site.
  }
}

/** "tiktok", "instagram", "youtube", "link" ou "arquivo", a partir do link de origem do vídeo. */
export function videoOrigin(link: string | null | undefined): string {
  if (!link) return "arquivo"
  try {
    const host = new URL(link).hostname.replace(/^www\./, "")
    if (/(^|\.)tiktok\.com$/.test(host)) return "tiktok"
    if (/(^|\.)instagram\.com$/.test(host)) return "instagram"
    if (/(^|\.)(youtube\.com|youtu\.be)$/.test(host)) return "youtube"
    return "link"
  } catch {
    return "link"
  }
}

/** Faixa de idade do cadastro, para ver o corte de 18 sem guardar a idade exata. */
export function ageRange(age: number): string {
  if (age < 18) return "menor"
  if (age === 18) return "18"
  if (age <= 24) return "19-24"
  if (age <= 34) return "25-34"
  return "35+"
}
