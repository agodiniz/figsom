export const WHATSAPP_STICKER_SECONDS = 5
/** Duração usada no arquivo do WhatsApp: 5s exatos falham no app, então fica uma margem. */
export const WHATSAPP_CLIP_SECONDS = 4.9

export function whatsappClipSeconds(selectionSeconds: number) {
  if (!Number.isFinite(selectionSeconds) || selectionSeconds <= 0) return 0
  return Math.min(selectionSeconds, WHATSAPP_CLIP_SECONDS)
}

export function needsSeparateWhatsappFile(selectionSeconds: number) {
  return selectionSeconds > WHATSAPP_CLIP_SECONDS
}
