import { DEFAULT_NAME } from "@/lib/whatsapp-entry"
import type { Reaction } from "@/lib/reactions"

/**
 * Comentários nas figurinhas: regras que valem no servidor e na tela. Sem dependências de servidor.
 * Tabelas em sql/026_sticker_comments.sql; consultas em lib/comments-db.ts.
 */

/** O mesmo CHECK de sql/026_sticker_comments.sql. */
export const COMMENT_MAX_LENGTH = 300

/** Comentários (sem contar as respostas) por página da folha. */
export const COMMENTS_PAGE_SIZE = 20

/** Respostas que vêm com cada comentário. Passou disso, as mais antigas ficam (raro numa figurinha). */
export const REPLIES_PER_COMMENT = 50

export type StickerComment = {
  id: string
  parentId: string | null
  body: string
  createdAt: string
  /** Nome curto (displayName) de quem comentou. Sem foto: a conta não tem como definir uma de forma segura. */
  author: { name: string }
  /** Comentário da conta de quem pede: ela pode apagar. */
  mine: boolean
  reactionCount: number
  topReactions: Reaction[]
  myReaction: Reaction | null
  /** Só nos comentários (não nas respostas): as respostas, da mais antiga para a mais nova. */
  replies?: StickerComment[]
}

export type CommentPage = { comments: StickerComment[]; nextCursor: string | null; commentCount: number }

/**
 * Texto que vai para o banco: sem caracteres de controle (a quebra de linha fica, no máximo duas seguidas), sem
 * espaços nas pontas e cortado no limite. Vazio: null.
 */
export function normalizeCommentBody(input: unknown): string | null {
  if (typeof input !== "string") return null
  const cleaned = input
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F​-‏‪-‮⁦-⁩]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
  if (!cleaned) return null
  return Array.from(cleaned).slice(0, COMMENT_MAX_LENGTH).join("")
}

/**
 * Palavrões, xingamentos e termos de ódio que barram o comentário. Comparados depois de `normalizeWord` (sem acento,
 * minúsculas, números trocados por letras e letras repetidas juntadas), então "P0RRAAA" e "pôrra" pegam.
 * Termina em "*": qualquer palavra que comece assim. Fica de fora o que é gíria comum de elogio ("foda", "puto" de
 * bravo), o que muda de sentido com a intenção ("neguinho") e palavra que também é nome de bicho ou coisa ("piranha",
 * "macaco", "rola").
 */
const BLOCKED_WORDS = [
  // Palavrões
  "porra", "caralh*", "buceta*", "boceta*", "xoxota*", "piroca*", "cacete", "foder", "fuder", "fodase", "fudid*",
  "fodid*", "puta", "putas", "putinh*", "putaria", "arromba*", "cuzao", "cuzona", "cusao", "bosta", "merda",
  "vagabund*", "vadia*", "biscate", "fdp", "vsf", "vtnc", "tnc", "pnc",
  // Ódio e preconceito
  "viado", "viadinh*", "veado", "boiola*", "baitola*", "bichona", "traveco*", "sapatao", "retardad*", "mongoloide",
  "crioulo", "nazista*", "judeuzinh*",
]

/** Frases que, juntas, são xingamento (cada palavra sozinha não é). Também normalizadas. */
const BLOCKED_PHRASES = ["filho da puta", "vai se fuder", "vai se foder", "tomar no cu", "pau no cu", "se mata seu", "se mata sua"]

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i" }

/** Minúsculas, sem acento, com "0" como "o" e "rrr" como "r". */
export function normalizeWord(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[01345!7@$]/g, (char) => LEET[char] ?? char)
    .replace(/[^a-z\s]/g, " ")
    .replace(/([a-z])\1+/g, "$1")
}

const WORDS = BLOCKED_WORDS.map((word) => ({ stem: normalizeWord(word.replace("*", "")), prefix: word.endsWith("*") }))
const PHRASES = BLOCKED_PHRASES.map((phrase) => normalizeWord(phrase).split(/\s+/).join(" "))

/** Link de verdade ou disfarçado ("site.com", "wa.me/..."): comentário não é lugar de propaganda nem golpe. */
const LINK = /(https?:\/\/|www\.|\b[a-z0-9-]{2,}\s?\.\s?(com|net|org|br|me|io|ly|gg|link|xyz|site|online|shop|app|tk)\b|wa\.me|t\.me\/)/i

export type CommentProblem = "empty" | "words" | "link"

/** Por que o comentário não pode ir (null: pode). */
export function commentProblem(body: string | null): CommentProblem | null {
  if (!body) return "empty"
  if (LINK.test(body)) return "link"
  const tokens = normalizeWord(body).split(/\s+/).filter(Boolean)
  // "p o r r a": letras soltas em sequência contam como uma palavra só.
  const joined: string[] = []
  let run = ""
  for (const token of tokens) {
    if (token.length === 1) run += token
    else {
      if (run.length > 1) joined.push(run.replace(/([a-z])\1+/g, "$1"))
      run = ""
    }
  }
  if (run.length > 1) joined.push(run.replace(/([a-z])\1+/g, "$1"))
  const blocked = (token: string) => WORDS.some(({ stem, prefix }) => (prefix ? token.startsWith(stem) : token === stem))
  if (tokens.some(blocked) || joined.some(blocked)) return "words"
  const text = ` ${tokens.join(" ")} `
  if (PHRASES.some((phrase) => text.includes(` ${phrase} `))) return "words"
  return null
}

export const COMMENT_PROBLEM_MESSAGES: Record<CommentProblem, string> = {
  empty: "Escreva alguma coisa antes de mandar.",
  words: "Esse comentário tem palavras que não são permitidas aqui. Reescreva sem elas.",
  link: "Comentários não podem ter links.",
}

/** "Tiago Moraes Diniz" vira "Tiago D.": o nome da conta é completo, e o comentário é público. */
export function displayName(name: string | null | undefined) {
  // Entrou pelo WhatsApp e não escolheu um nome: não mostra "Sem n.".
  if (name?.trim() === DEFAULT_NAME) return "Alguém"
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "Alguém"
  const first = Array.from(parts[0]).slice(0, 24).join("")
  if (parts.length === 1) return first
  const last = Array.from(parts.at(-1) ?? "")[0]?.toUpperCase()
  return last ? `${first} ${last}.` : first
}

/** "agora", "5 min", "3 h", "2 d", "4 sem" e, passando de um ano, "1 a". */
export function commentAge(createdAt: string, now = Date.now()) {
  const seconds = Math.max(0, (now - new Date(createdAt).getTime()) / 1000)
  if (!Number.isFinite(seconds) || seconds < 60) return "agora"
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} h`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days} d`
  if (days < 365) return `${Math.floor(days / 7)} sem`
  return `${Math.floor(days / 365)} a`
}

/** timestamptz::text do Postgres, como "2026-12-04 12:00:00.123456+00". */
const POSTGRES_TIME = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(\.\d{1,6})?([+-]\d{2}(:?\d{2})?|Z)?$/

/** Cursor da próxima página: data (texto do Postgres, com microssegundos) e id do último comentário. */
export function encodeCommentCursor(createdAt: string, id: string) {
  return Buffer.from(`${createdAt}|${id}`).toString("base64url")
}

export function decodeCommentCursor(cursor: unknown): { createdAt: string; id: string } | null {
  if (typeof cursor !== "string" || cursor.length > 200) return null
  try {
    const [createdAt, id] = Buffer.from(cursor, "base64url").toString("utf8").split("|")
    if (!createdAt || !id || !POSTGRES_TIME.test(createdAt) || id.length > 64) return null
    return { createdAt, id }
  } catch {
    return null
  }
}
