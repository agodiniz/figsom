export const WHATSAPP_STICKER_SECONDS = 5
/** Trecho que o editor abre e deixa escolher (na velocidade normal): os 5s do WhatsApp. */
export const EDITOR_CLIP_SECONDS = WHATSAPP_STICKER_SECONDS
/**
 * Duração do arquivo que vai para o WhatsApp: 5s exatos falham no app, então ele é cortado com uma margem. Um trecho
 * de 5s no editor sai com a versão do site inteira e um arquivo separado de 4,9s para o WhatsApp.
 */
export const WHATSAPP_CLIP_SECONDS = 4.9

export function whatsappClipSeconds(selectionSeconds: number) {
  if (!Number.isFinite(selectionSeconds) || selectionSeconds <= 0) return 0
  return Math.min(selectionSeconds, WHATSAPP_CLIP_SECONDS)
}

export function needsSeparateWhatsappFile(selectionSeconds: number) {
  return selectionSeconds > WHATSAPP_CLIP_SECONDS
}
