/**
 * De onde a pessoa chegou em /creditos. Os links do bot (bot/src/request.ts) usam o mesmo formato: `de=bot` mais o ponto
 * da oferta e o UTM, que o PostHog lê no $pageview mesmo se o evento nosso se perder.
 */
import type { OfferPoint } from "@/lib/plan-options"

export const BOT_LINK_ORIGINS = [
  "aviso_sem_selo",
  "limite_envio",
  "limite_link",
  "pacote",
  "creditos_esgotados",
  "plano_vencendo",
  "conta_gratis",
  "bot",
  // Mensagens antigas que ainda estão nas conversas.
  "limite_gratis",
  "pacote_incompleto",
] as const

/**
 * Origens cujo link de um toque termina na Carteira, não na compra: o convite do bot para criar a conta e ter mais
 * envios por dia.
 */
export const WALLET_ORIGINS: readonly BotLinkOrigin[] = ["conta_gratis"]

export type BotLinkOrigin = (typeof BOT_LINK_ORIGINS)[number]

const ORIGIN = /^[a-z0-9_-]{1,40}$/

export function sanitizeBotOrigin(value: string | null | undefined): BotLinkOrigin | null {
  if (!value || !(BOT_LINK_ORIGINS as readonly string[]).includes(value)) return null
  return value as BotLinkOrigin
}

/** Origem curta e sem segredo, vinda da query. Null se vier lixo. */
export function readOrigem(value: string | null | undefined): string | null {
  if (!value || !ORIGIN.test(value)) return null
  return value
}

/** O ponto da oferta de cada mensagem do bot. Igual a offerPoint de bot/src/request.ts (os testes conferem). */
export function botOfferPoint(origem: BotLinkOrigin): OfferPoint {
  if (origem === "limite_link" || origem === "pacote") return origem
  if (origem === "pacote_incompleto") return "pacote"
  return origem === "plano_vencendo" || origem === "bot" || origem === "aviso_sem_selo" ? "perfil" : "limite_envio"
}

/** Query da tela do plano quando o clique saiu de uma mensagem do bot. */
export function planSearch(origem: string | null | undefined): string {
  const campaign = sanitizeBotOrigin(origem) ?? "bot"
  return new URLSearchParams({
    de: "bot",
    origem: campaign,
    ponto: botOfferPoint(campaign),
    utm_source: "whatsapp_bot",
    utm_medium: "bot",
    utm_campaign: campaign,
  }).toString()
}

/** Carteira com a origem e o UTM do bot, para quem chegou pelo convite de criar a conta. */
export function walletSearch(origem: BotLinkOrigin): string {
  return new URLSearchParams({
    origem,
    utm_source: "whatsapp_bot",
    utm_medium: "bot",
    utm_campaign: origem,
  }).toString()
}

/** Para onde o link de um toque leva depois de entrar ou cadastrar: a Carteira ou o plano, conforme a origem. */
export function botLinkDestination(origem: string | null | undefined): string {
  const campaign = sanitizeBotOrigin(origem)
  if (campaign && WALLET_ORIGINS.includes(campaign)) return `/carteira?${walletSearch(campaign)}`
  return `/creditos?${creditsSearch(origem)}`
}

/** Query da compra de créditos quando o clique saiu de uma mensagem do bot. */
export function creditsSearch(origem: string | null | undefined): string {
  const campaign = sanitizeBotOrigin(origem) ?? "bot"
  return new URLSearchParams({
    de: "bot",
    origem: campaign,
    utm_source: "whatsapp_bot",
    utm_medium: "bot",
    utm_campaign: campaign,
  }).toString()
}

/** Link interno do site para a compra, com a origem do clique (menu, home, saldo baixo…). */
export function creditsHref(origem: string): string {
  return `/creditos?origem=${encodeURIComponent(readOrigem(origem) ?? "site")}`
}
