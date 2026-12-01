/** Caminho interno para voltar depois do login. Recusa URL externa ("//site", "https://…"). */
export function safeReturnPath(value: string | null | undefined): string | null {
  if (!value || typeof value !== "string") return null
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return null
  if (/[\u0000-\u001F]/.test(value)) return null
  return value.slice(0, 200)
}
