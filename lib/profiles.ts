import { commentProblem, normalizeCommentBody } from "@/lib/comments"

/**
 * Perfil público e seguir, no modelo do X: regras que valem no servidor e na tela. Sem dependências de servidor.
 * Tabelas em sql/034_profiles_follows.sql e sql/035_profile_details.sql; consultas em lib/profiles-db.ts.
 */

/** O mesmo CHECK de sql/034_profiles_follows.sql. */
export const HANDLE_PATTERN = /^[a-z0-9_][a-z0-9_.]{1,18}[a-z0-9_]$/
export const HANDLE_MIN = 3
export const HANDLE_MAX = 20

/** Os mesmos CHECK de sql/035_profile_details.sql. */
export const DISPLAY_NAME_MAX = 50
export const BIO_MAX = 160
export const LOCATION_MAX = 30
export const WEBSITE_MAX = 100

/** Apelidos que confundiriam com o site, a equipe ou páginas dele. */
const RESERVED = new Set([
  "admin", "administrador", "adm", "moderacao", "moderador", "mod", "suporte", "ajuda", "contato", "equipe", "oficial",
  "figsom", "figurinhas", "figurinha", "feed", "perfil", "perfis", "seguindo", "seguidores", "pacotes", "carteira",
  "creditos", "criar", "entrar", "cadastro", "convite", "convidar", "inicio", "termos", "privacidade", "cookies",
  "remocao", "whatsapp", "bot", "api", "root", "sistema", "null", "undefined", "editar", "explorar",
  "figurinhascomaudio", "comaudio",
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

/** Os campos que a pessoa edita, já limpos. Vazio vira null (o nome cai no nome curto da conta). */
export type ProfileFields = {
  displayName: string | null
  bio: string | null
  location: string | null
  website: string | null
}

export type FieldProblem = { field: keyof ProfileFields; message: string }

/** Uma linha só: sem caracteres de controle e com espaços juntados. */
function singleLine(input: unknown, max: number): string | null {
  if (typeof input !== "string") return null
  const text = input.replace(/[\u0000-\u001F\u007F​-‏‪-‮⁦-⁩]/g, " ").replace(/\s+/g, " ").trim()
  return text ? Array.from(text).slice(0, max).join("") : null
}

/** Bio: até 4 linhas, as regras de texto do comentário e o limite do X. */
function normalizeBio(input: unknown): string | null {
  const body = normalizeCommentBody(input)
  if (!body) return null
  const lines = body.split("\n").slice(0, 4).join("\n")
  return Array.from(lines).slice(0, BIO_MAX).join("") || null
}

/**
 * Site do perfil: aceita "meusite.com.br" e guarda "https://meusite.com.br". Só http(s), com domínio de verdade,
 * sem usuário e senha no endereço. Inválido: undefined (null é o campo vazio).
 */
export function normalizeWebsite(input: unknown): string | null | undefined {
  if (typeof input !== "string") return null
  const text = input.trim()
  if (!text) return null
  if (text.length > WEBSITE_MAX) return undefined
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`
  try {
    const url = new URL(withScheme)
    if (url.protocol !== "https:" && url.protocol !== "http:") return undefined
    if (url.username || url.password) return undefined
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(url.hostname)) return undefined
    const href = url.href.replace(/\/$/, "")
    return href.length <= WEBSITE_MAX ? href : undefined
  } catch {
    return undefined
  }
}

/** Como o site aparece no perfil: sem "https://" e sem "www.", como no X. */
export function websiteLabel(href: string) {
  return href.replace(/^https?:\/\//, "").replace(/^www\./, "")
}

/** Limpa os campos e diz o primeiro problema (palavrão, link fora do campo de site, endereço inválido). */
export function parseProfileFields(body: Record<string, unknown>): { fields: ProfileFields } | { problem: FieldProblem } {
  const displayName = singleLine(body.displayName, DISPLAY_NAME_MAX)
  const bio = normalizeBio(body.bio)
  const location = singleLine(body.location, LOCATION_MAX)
  const website = normalizeWebsite(body.website)
  for (const [field, value, label] of [
    ["displayName", displayName, "O nome"],
    ["bio", bio, "A bio"],
    ["location", location, "A localização"],
  ] as const) {
    const problem = value ? commentProblem(value) : null
    if (problem === "words") return { problem: { field, message: `${label} tem palavras que não são permitidas aqui.` } }
    if (problem === "link") {
      return { problem: { field, message: `${label} não pode ter link. Use o campo Site.` } }
    }
  }
  if (website === undefined) {
    return { problem: { field: "website", message: "Esse site não parece um endereço válido (ex.: meusite.com.br)." } }
  }
  return { fields: { displayName, bio, location, website } }
}

/** Foto e capa: tamanho em pixels que o navegador manda (lib/profile-image.ts) e o teto do arquivo. */
export const PROFILE_IMAGES = {
  avatar: { width: 400, height: 400, maxBytes: 300_000 },
  banner: { width: 1500, height: 500, maxBytes: 700_000 },
} as const

export type ProfileImageKind = keyof typeof PROFILE_IMAGES

export function isProfileImageKind(value: unknown): value is ProfileImageKind {
  return value === "avatar" || value === "banner"
}

/**
 * Largura e altura de um JPEG, lidas do cabeçalho (marcador SOF). Null quando não é JPEG inteiro: sem FFD8 no começo,
 * sem FFD9 no fim ou sem SOF. Não confia no tipo que o navegador diz.
 */
export function jpegSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null
  if (bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) return null
  let offset = 2
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) return null
    const marker = bytes[offset + 1]
    if (marker === 0xff) {
      offset += 1
      continue
    }
    if (marker === 0xd9 || marker === 0xda) return null
    const length = (bytes[offset + 2] << 8) | bytes[offset + 3]
    if (length < 2) return null
    // SOF0..SOF15, menos DHT (C4), JPG (C8) e DAC (CC).
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (offset + 9 > bytes.length) return null
      return {
        height: (bytes[offset + 5] << 8) | bytes[offset + 6],
        width: (bytes[offset + 7] << 8) | bytes[offset + 8],
      }
    }
    offset += 2 + length
  }
  return null
}

/** Por que a imagem não serve; null: serve. */
export function profileImageProblem(kind: ProfileImageKind, bytes: Uint8Array): string | null {
  const rule = PROFILE_IMAGES[kind]
  if (bytes.length > rule.maxBytes) return "A imagem ficou pesada demais. Tenta outra."
  const size = jpegSize(bytes)
  if (!size) return "A imagem precisa ser um JPEG."
  if (size.width !== rule.width || size.height !== rule.height) return "A imagem veio no tamanho errado. Tenta de novo."
  return null
}

/** Para o link do perfil: /perfil/<apelido>. */
export function profilePath(handle: string) {
  return `/perfil/${encodeURIComponent(handle)}`
}

/** "Entrou em março de 2015", como no X. */
export function joinedLabel(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  const month = date.toLocaleDateString("pt-BR", { month: "long", timeZone: "America/Sao_Paulo" })
  const year = date.toLocaleDateString("pt-BR", { year: "numeric", timeZone: "America/Sao_Paulo" })
  return `Entrou em ${month} de ${year}`
}

/** Autor de uma figurinha que tem perfil público. Sem perfil, a figurinha não traz autor. */
export type StickerCreator = {
  handle: string
  /** Nome de exibição do perfil ou, sem ele, o nome curto da conta (displayName). */
  name: string
  /** Foto do perfil; null sem foto ou com a foto fora do ar por denúncia. */
  avatarUrl: string | null
  /** A conta de quem vê segue esse perfil. */
  following: boolean
  /** O perfil é da conta de quem vê: sem botão de seguir. */
  mine: boolean
  /** O perfil da casa (figurinhascomaudio.app): as figurinhas que a equipe publicou pelo coletor, sem conta. */
  house?: boolean
}

/**
 * O "perfil" do próprio site, para as figurinhas publicadas pelo coletor (tools/coletor-figurinhas): sem conta, com
 * "sourceUrl". Não segue o HANDLE_PATTERN de propósito (tem 22 caracteres e ".app"): ninguém consegue pegar o apelido.
 */
export const HOUSE_HANDLE = "figurinhascomaudio.app"
export const HOUSE_CREATOR: StickerCreator = {
  handle: HOUSE_HANDLE,
  name: HOUSE_HANDLE,
  avatarUrl: null,
  following: false,
  mine: false,
  house: true,
}

export type PublicProfile = {
  handle: string
  name: string
  bio: string | null
  location: string | null
  website: string | null
  avatarUrl: string | null
  bannerUrl: string | null
  /** Quando a conta foi criada (ISO). */
  joinedAt: string
  followerCount: number
  followingCount: number
  stickerCount: number
  following: boolean
  /** O perfil segue a conta de quem vê ("Segue você"). */
  followsYou: boolean
  mine: boolean
}

/** Uma linha das listas de seguidores e de quem o perfil segue. */
export type ProfileListItem = Pick<PublicProfile, "handle" | "name" | "bio" | "avatarUrl" | "following" | "followsYou" | "mine">

/** Nome que aparece: o de exibição do perfil ou, sem ele, o nome curto da conta. */
export function shownName(displayNameField: string | null | undefined, accountName: string | null, short: (name: string | null) => string) {
  return displayNameField?.trim() || short(accountName)
}

export function parseCreator(value: unknown, short: (name: string | null) => string): StickerCreator | null {
  const data = typeof value === "string" ? safeJson(value) : value
  if (!data || typeof data !== "object") return null
  if ((data as Record<string, unknown>).house === true) return HOUSE_CREATOR
  const { handle, name, displayName, avatarUrl, following, mine } = data as Record<string, unknown>
  if (typeof handle !== "string" || !HANDLE_PATTERN.test(handle)) return null
  return {
    handle,
    name: shownName(typeof displayName === "string" ? displayName : null, typeof name === "string" ? name : null, short),
    avatarUrl: typeof avatarUrl === "string" && avatarUrl.startsWith("https://") ? avatarUrl : null,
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
