/**
 * De onde a pessoa chegou em /creditos. Os links do bot (bot/src/request.ts) usam o mesmo formato:
 * `de=bot` (o evento antigo link_creditos_do_bot_aberto) mais UTM, que o PostHog lê no $pageview
 * mesmo se o evento nosso se perder.
 */
export const BOT_LINK_ORIGINS = ["aviso_sem_selo", "limite_gratis", "pacote_incompleto", "bot"] as const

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

/** Query da compra quando o clique saiu de uma mensagem do bot. */
export function creditsSearch(origem: string | null | undefined): string {
  const campaign = sanitizeBotOrigin(origem) ?? "bot"
  return new URLSearchParams({
    de: "bot",
    origem: campaign,
    utm_source: "whatsapp",
    utm_medium: "bot",
    utm_campaign: campaign,
  }).toString()
}

/** Link interno do site para a compra, com a origem do clique (menu, home, saldo baixo…). */
export function creditsHref(origem: string): string {
  return `/creditos?origem=${encodeURIComponent(readOrigem(origem) ?? "site")}`
}
