/**
 * Número do bot do Figurinhas com áudio (pasta bot/). O usuário abre a conversa já com o código da
 * figurinha escrito e o bot responde com a figurinha com som.
 */

export const STICKER_CODE_PREFIX = "FIG-"

/** Só dígitos com DDI, como o wa.me exige. Null quando o bot não está configurado. */
export function normalizeBotNumber(value: string | undefined | null) {
  const digits = (value ?? "").replace(/\D/g, "")
  return digits.length >= 10 && digits.length <= 15 ? digits : null
}

export function botNumber() {
  return normalizeBotNumber(process.env.NEXT_PUBLIC_FIGSOM_BOT_NUMBER)
}

/**
 * Código curto depois do código da figurinha ("FIG-<id> #abc12345"): liga o pedido no bot ao navegador que tocou no
 * botão, para o PostHog (sql/033_bot_refs.sql). 8 letras minúsculas ou dígitos. O bot lê com o mesmo formato.
 */
export const BOT_REF = /^[a-z0-9]{8}$/

export function isBotRef(value: unknown): value is string {
  return typeof value === "string" && BOT_REF.test(value)
}

export function stickerRequestText(stickerId: string, ref?: string | null) {
  const tag = ref && isBotRef(ref) ? ` #${ref}` : ""
  return `Quero esta figurinha com som 🔊 ${STICKER_CODE_PREFIX}${stickerId}${tag}`
}

export function soundStickerChatHref(stickerId: string, number: string | null = botNumber(), ref?: string | null) {
  if (!number) return null
  return `https://wa.me/${number}?text=${encodeURIComponent(stickerRequestText(stickerId, ref))}`
}

/** Pacote inteiro: o bot manda todas as figurinhas do pacote, uma depois da outra. */
export const PACK_CODE_PREFIX = "PACOTE-"

export function packRequestText(packId: string, name?: string) {
  const label = name?.trim() ? ` "${name.trim()}"` : ""
  return `Quero as figurinhas do pacote${label} 🔊 ${PACK_CODE_PREFIX}${packId}`
}

export function packChatHref(packId: string, name?: string, number: string | null = botNumber()) {
  if (!number) return null
  return `https://wa.me/${number}?text=${encodeURIComponent(packRequestText(packId, name))}`
}

export type VideoPlatform ="tiktok" | "instagram" | "youtube"

export const VIDEO_PLATFORM_NAME: Record<VideoPlatform, string> = {
  tiktok: "TikTok",
  instagram: "Instagram",
  youtube: "YouTube",
}

/**
 * Plataformas que o site não busca por enquanto. O YouTube pede login ao IP da Vercel ("Sign in to confirm
 * you're not a bot"), no youtubei.js e no yt-dlp. O bot, em outro servidor, continua aceitando esses links.
 * Para religar, tire a plataforma daqui.
 */
export const SITE_PAUSED_PLATFORMS: readonly VideoPlatform[] = ["youtube"]

/** Plataformas que o site busca, na ordem de exibição. */
export const SITE_LINK_PLATFORMS = (Object.keys(VIDEO_PLATFORM_NAME) as VideoPlatform[]).filter(
  (platform) => !SITE_PAUSED_PLATFORMS.includes(platform),
)

export function pausedPlatformMessage(platform: VideoPlatform) {
  return `Por enquanto não dá para buscar vídeos do ${VIDEO_PLATFORM_NAME[platform]} pelo site. Use um link do TikTok ou do Instagram, ou envie um vídeo do celular.`
}

/**
 * Os mesmos endereços de bot/src/link-download.ts: o que o site aceita, o bot sabe baixar. Como no bot, o link pode vir
 * no meio de um texto (o compartilhar de alguns apps cola uma frase junto). O grupo 1 é o link; antes dele, o começo do
 * texto ou um caractere que não faz parte de um endereço, para "golpe.com/tiktok.com/x" não passar por TikTok. Sem
 * lookbehind, que derruba o arquivo inteiro em Safari antigo.
 */
const BEFORE_LINK = String.raw`(?:^|[^\w.@/-])`
const VIDEO_LINK_PATTERNS: [VideoPlatform, RegExp][] = [
  ["tiktok", new RegExp(`${BEFORE_LINK}((?:https?://)?(?:[a-z0-9-]+\\.)?tiktok\\.com/\\S+)`, "i")],
  [
    "instagram",
    new RegExp(`${BEFORE_LINK}((?:https?://)?(?:www\\.)?(?:instagram\\.com|instagr\\.am)/(?:[^\\s/]+/)?(?:reels?|p|tv)/\\S+)`, "i"),
  ],
  [
    "youtube",
    new RegExp(
      `${BEFORE_LINK}((?:https?://)?(?:(?:www|m|music)\\.)?(?:youtube\\.com/(?:watch\\?\\S*v=|shorts/|live/|embed/)|youtu\\.be/)\\S+)`,
      "i",
    ),
  ],
]

/** Pontuação que cola no fim do link quando ele vem numa frase: "veja (https://…)!" */
const TRAILING_PUNCTUATION = /[)\]}>.,;:!?"'”’»]+$/

/**
 * O texto tem algum endereço da web ("https://…", "www.…" ou "site.com/…")? Separa quem colou um link de outro site
 * de quem tocou em Colar com outra coisa copiada (o caso mais comum de "link inválido" no /criar).
 */
export function looksLikeUrl(text: string) {
  return /(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\/\S*/i.test(text)
}

/** Redes que as pessoas mais tentam colar; o resto vira "outro". */
const LINK_SITES: [string, RegExp][] = [
  ["tiktok", /(?:^|\.)tiktok\.com$/],
  ["instagram", /(?:^|\.)(?:instagram\.com|instagr\.am)$/],
  ["youtube", /(?:^|\.)(?:youtube\.com|youtu\.be)$/],
  ["kwai", /(?:^|\.)(?:kwai\.com|kw\.ai|kwai-video\.com)$/],
  ["facebook", /(?:^|\.)(?:facebook\.com|fb\.watch|fb\.com)$/],
  ["x", /(?:^|\.)(?:x\.com|twitter\.com)$/],
  ["threads", /(?:^|\.)threads\.(?:net|com)$/],
  ["pinterest", /(?:^|\.)(?:pinterest\.[a-z.]+|pin\.it)$/],
  ["whatsapp", /(?:^|\.)(?:whatsapp\.com|wa\.me)$/],
]

/**
 * De que rede é o primeiro endereço do texto, para o PostHog (`dominio` no link_falhou): só o nome da rede ou "outro",
 * nunca o link nem o domínio de outro site. Null quando o texto não tem endereço.
 */
export function linkSite(text: string): string | null {
  const host = /(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})(?=[/:?#\s]|$)/i.exec(text.trim())?.[1]?.toLowerCase()
  if (!host) return null
  return LINK_SITES.find(([, pattern]) => pattern.test(host))?.[0] ?? "outro"
}

/**
 * Primeiro link de vídeo aceito no texto, já limpo, ou null. Aceita o link sozinho, sem "https://", ou no meio de uma
 * frase colada do app.
 */
export function parseVideoLink(raw: string): { url: string; platform: VideoPlatform } | null {
  const text = raw.trim()
  if (!text) return null
  let best: { url: string; platform: VideoPlatform; index: number } | null = null
  for (const [platform, pattern] of VIDEO_LINK_PATTERNS) {
    const match = pattern.exec(text)
    if (!match?.[1]) continue
    const index = match.index + match[0].length - match[1].length
    if (best && best.index <= index) continue
    const found = match[1].replace(TRAILING_PUNCTUATION, "")
    best = { url: /^https?:\/\//i.test(found) ? found : `https://${found}`, platform, index }
  }
  return best && { url: best.url, platform: best.platform }
}

/** "42", "42s", "0:42" ou "1:02:03". Vazio é válido (começa do início). */
export function isValidStartTime(value: string) {
  const t = value.trim()
  if (!t) return true
  if (/^\d+s?$/i.test(t)) return true
  return /^\d{1,2}(?::[0-5]?\d){1,2}$/.test(t)
}

export function linkRequestText(url: string, start = "") {
  const time = start.trim()
  return `Quero figurinha com som 🔊 ${time ? `${time} ` : ""}${url}`
}

export function linkStickerChatHref(url: string, start = "", number: string | null = botNumber()) {
  if (!number) return null
  return `https://wa.me/${number}?text=${encodeURIComponent(linkRequestText(url, start))}`
}
