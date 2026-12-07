/**
 * De onde a pessoa chegou em /creditos. Os links do bot (bot/src/request.ts) usam o mesmo formato:
 * `de=bot` (o evento antigo link_creditos_do_bot_aberto) mais UTM, que o PostHog lê no $pageview
 * mesmo se o evento nosso se perder.
 */
export const BOT_LINK_ORIGINS = ["aviso_sem_selo", "limite_gratis", "pacote_incompleto", "conta_gratis", "bot"] as const

/**
 * Origens cujo link de um toque termina na Carteira, não na compra: o convite do bot para criar a conta e liberar as
 * grátis que faltam hoje.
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

/** Carteira com a origem e o UTM do bot, para quem chegou pelo convite de criar a conta. */
export function walletSearch(origem: BotLinkOrigin): string {
  return new URLSearchParams({
    origem,
    utm_source: "whatsapp",
    utm_medium: "bot",
    utm_campaign: origem,
  }).toString()
}

/** Para onde o link de um toque leva depois de entrar ou cadastrar: a Carteira ou a compra, conforme a origem. */
export function botLinkDestination(origem: string | null | undefined): string {
  const campaign = sanitizeBotOrigin(origem)
  if (campaign && WALLET_ORIGINS.includes(campaign)) return `/carteira?${walletSearch(campaign)}`
  return `/creditos?${creditsSearch(origem)}`
}

/** Link interno do site para a compra, com a origem do clique (menu, home, saldo baixo…). */
export function creditsHref(origem: string): string {
  return `/creditos?origem=${encodeURIComponent(readOrigem(origem) ?? "site")}`
}
