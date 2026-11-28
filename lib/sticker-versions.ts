export const WHATSAPP_STICKER_SECONDS = 5

export function whatsappClipSeconds(selectionSeconds: number) {
  if (!Number.isFinite(selectionSeconds) || selectionSeconds <= 0) return 0
  return Math.min(selectionSeconds, WHATSAPP_STICKER_SECONDS)
}

export function needsSeparateWhatsappFile(selectionSeconds: number) {
  return selectionSeconds > WHATSAPP_STICKER_SECONDS
}
