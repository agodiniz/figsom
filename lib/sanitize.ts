/** O nome da figurinha é obrigatório: é por ele que a busca do site e o Google acham a figurinha. */
export const TITLE_MIN_LENGTH = 3
export const TITLE_MAX_LENGTH = 80
export const TITLE_REQUIRED_MESSAGE = "Dê um nome à figurinha (pelo menos 3 letras)."

export function sanitizeTitle(input: unknown): string | null {
  if (typeof input !== "string") return null
  const cleaned = input
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/[<>]/g, "")
    .trim()
  if (!cleaned) return null
  return Array.from(cleaned).slice(0, TITLE_MAX_LENGTH).join("")
}

/** Nome que serve para publicar: limpo e com o tamanho mínimo. */
export function isValidTitle(title: string | null): title is string {
  return title !== null && Array.from(title).length >= TITLE_MIN_LENGTH
}

export function safeErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "unknown"
  return message.replace(/postgres(?:ql)?:\/\/\S+/gi, "postgresql://redacted")
}
