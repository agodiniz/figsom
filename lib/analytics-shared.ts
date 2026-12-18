/**
 * Funções de analytics sem o PostHog: o servidor (cadastro) e os testes importam daqui.
 * O navegador reexporta em lib/analytics.ts.
 */

/** Separa os eventos do modelo de créditos que voltou em 17/12 dos de antes. O mesmo valor vai do servidor e do bot. */
export const MODEL_VERSION = "monetizacao_v2"

/**
 * Id anônimo do PostHog que o navegador mandou no corpo de um pedido (`ph`), conferido: curto e sem espaço. Existe
 * mesmo sem o aceite da medição (aí só na memória da aba), então é o que liga o pedido do servidor à visita.
 */
export function readPosthogId(value: unknown): string | null {
  return typeof value === "string" && /^[\w.:$-]{1,200}$/.test(value) ? value : null
}

/** Cookie com o lugar de onde o pedido de cadastro abriu ("envio", "login"), lido no cadastro_concluido do servidor. */
export const SIGNUP_PLACE_COOKIE = "figsom-lugar-cadastro"

/** Faixa de idade do cadastro, para ver o corte de 18 sem guardar a idade exata. */
export function ageRange(age: number): string {
  if (age < 18) return "menor"
  if (age === 18) return "18"
  if (age <= 24) return "19-24"
  if (age <= 34) return "25-34"
  return "35+"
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

/**
 * Caminho que pode ir numa propriedade de evento. O token de /whatsapp/<token> confirma o WhatsApp de uma
 * pessoa: sai daqui. O resto (pacote, origem, UTM) fica, cortado para não estourar o evento.
 */
export function analyticsPath(path: string): string {
  const redacted = path
    .replace(/\/whatsapp\/[^/?#&\s]+/g, "/whatsapp")
    .replace(/%2Fwhatsapp%2F[^%&#\s]+/gi, "%2Fwhatsapp")
  const hash = redacted.indexOf("#")
  const withoutHash = hash === -1 ? redacted : redacted.slice(0, hash)
  const queryAt = withoutHash.indexOf("?")
  const pathname = queryAt === -1 ? withoutHash : withoutHash.slice(0, queryAt)
  if (queryAt === -1) return pathname.slice(0, 180)
  const params = new URLSearchParams(withoutHash.slice(queryAt + 1))
  params.delete("token")
  const query = params.toString()
  return (query ? `${pathname}?${query}` : pathname).slice(0, 180)
}

/**
 * Robô, navegador automatizado ou agente (o do Claude incluso): o PostHog nem inicia, para não entrar nos números.
 * O $virt_is_bot do PostHog pega pouco disso; os servidores de nuvem que abrem a home quase sempre se denunciam aqui.
 */
export function automatedBrowser(userAgent: string, webdriver: boolean): boolean {
  if (webdriver) return true
  return /bot\b|bot\/|crawl|spider|slurp|headless|lighthouse|puppeteer|playwright|selenium|phantomjs|claude|anthropic|chatgpt|openai|gptbot|perplexity|python-requests|curl\/|wget/i.test(
    userAgent,
  )
}
