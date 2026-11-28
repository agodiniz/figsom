/**
 * Número do bot do FigSom (pasta bot/). O usuário abre a conversa já com o código da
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

export function stickerRequestText(stickerId: string) {
  return `Quero esta figurinha com som 🔊 ${STICKER_CODE_PREFIX}${stickerId}`
}

export function soundStickerChatHref(stickerId: string, number: string | null = botNumber()) {
  if (!number) return null
  return `https://wa.me/${number}?text=${encodeURIComponent(stickerRequestText(stickerId))}`
}
