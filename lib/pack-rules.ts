/** Regras dos pacotes, sem dependências de servidor, para o site, a API e os testes. */

export const MAX_PACKS_PER_USER = 50
export const MAX_STICKERS_PER_PACK = 30
export const MAX_PACK_NAME = 40

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value)
}

/** Nome limpo (sem controle nem < >, espaços colapsados, até 40 caracteres) ou null se ficar vazio. */
export function sanitizePackName(input: unknown): string | null {
  if (typeof input !== "string") return null
  const cleaned = input
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
  if (!cleaned) return null
  return Array.from(cleaned).slice(0, MAX_PACK_NAME).join("").trim()
}
