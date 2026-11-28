export function sanitizeTitle(input: unknown): string | null {
  if (typeof input !== "string") return null
  const cleaned = input
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/[<>]/g, "")
    .trim()
  if (!cleaned) return null
  return Array.from(cleaned).slice(0, 80).join("")
}

export function safeErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "unknown"
  return message.replace(/postgres(?:ql)?:\/\/\S+/gi, "postgresql://redacted")
}
