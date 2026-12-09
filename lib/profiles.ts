import { commentProblem } from "@/lib/comments"

/**
 * Perfil público e seguir: regras que valem no servidor e na tela. Sem dependências de servidor.
 * Tabelas em sql/034_profiles_follows.sql; consultas em lib/profiles-db.ts.
 */

/** O mesmo CHECK de sql/034_profiles_follows.sql. */
export const HANDLE_PATTERN = /^[a-z0-9_][a-z0-9_.]{1,18}[a-z0-9_]$/
export const HANDLE_MIN = 3
export const HANDLE_MAX = 20

/** Apelidos que confundiriam com o site, a equipe ou páginas dele. */
const RESERVED = new Set([
  "admin", "administrador", "adm", "moderacao", "moderador", "mod", "suporte", "ajuda", "contato", "equipe", "oficial",
  "figsom", "figurinhas", "figurinha", "feed", "perfil", "perfis", "seguindo", "seguidores", "pacotes", "carteira",
  "creditos", "criar", "entrar", "cadastro", "convite", "convidar", "inicio", "termos", "privacidade", "cookies",
  "remocao", "whatsapp", "bot", "api", "root", "sistema", "null", "undefined",
])

export type HandleProblem = "length" | "chars" | "reserved" | "words" | "taken"

export const HANDLE_PROBLEM_MESSAGES: Record<HandleProblem, string> = {
  length: `O @apelido precisa ter de ${HANDLE_MIN} a ${HANDLE_MAX} caracteres.`,
  chars: "Use só letras sem acento, números, \"_\" e \".\" (o ponto não pode ficar no começo nem no fim).",
  reserved: "Esse @apelido é reservado. Escolha outro.",
  words: "Esse @apelido tem palavras que não são permitidas aqui.",
  taken: "Esse @apelido já é de outra pessoa. Escolha outro.",
}

/** Como a pessoa escreveu para como fica guardado: sem "@" na frente, sem espaços nas pontas, minúsculo. */
export function normalizeHandle(input: unknown): string | null {
  if (typeof input !== "string") return null
  const handle = input.trim().replace(/^@+/, "").toLowerCase()
  return handle || null
}

/** Por que o @apelido (já normalizado) não pode ser usado; null: pode. "taken" só o banco sabe. */
export function handleProblem(handle: string | null): Exclude<HandleProblem, "taken"> | null {
  if (!handle || handle.length < HANDLE_MIN || handle.length > HANDLE_MAX) return "length"
  if (!HANDLE_PATTERN.test(handle)) return "chars"
  if (RESERVED.has(handle.replace(/[._]/g, ""))) return "reserved"
  // "_" e "." separam palavras: "vai.se.foder" e "porra_123" pegam como num comentário.
  const words = handle.replace(/[._]+/g, " ")
  if (commentProblem(words) === "words" || commentProblem(handle) === "words") return "words"
  return null
}

/** Para o link do perfil: /perfil/<apelido>. */
export function profilePath(handle: string) {
  return `/perfil/${encodeURIComponent(handle)}`
}

/** Autor de uma figurinha que tem perfil público. Sem perfil, a figurinha não traz autor. */
export type StickerCreator = {
  handle: string
  /** Nome curto (displayName). */
  name: string
  /** A conta de quem vê segue esse perfil. */
  following: boolean
  /** O perfil é da conta de quem vê: sem botão de seguir. */
  mine: boolean
}

export type PublicProfile = {
  handle: string
  name: string
  followerCount: number
  followingCount: number
  stickerCount: number
  following: boolean
  mine: boolean
}

export function parseCreator(value: unknown, displayName: (name: string | null) => string): StickerCreator | null {
  const data = typeof value === "string" ? safeJson(value) : value
  if (!data || typeof data !== "object") return null
  const { handle, name, following, mine } = data as Record<string, unknown>
  if (typeof handle !== "string" || !HANDLE_PATTERN.test(handle)) return null
  return {
    handle,
    name: displayName(typeof name === "string" ? name : null),
    following: following === true,
    mine: mine === true,
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}
