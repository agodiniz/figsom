import { normalizeSearch } from "@/lib/categories"

/**
 * A busca do feed aceita nome ou link. Link de uma figurinha nossa (/feed/<id>, o antigo #figurinha-<id>) abre a
 * figurinha; qualquer outro link procura pelo vídeo de origem (sourceUrl). Sem cara de link, é busca pelo nome.
 */
export type SearchQuery =
  | { kind: "name"; text: string }
  | { kind: "sticker"; id: string }
  | { kind: "source"; link: string }

const STICKER_ID = /^[A-Za-z0-9-]{8,64}$/
const LOOKS_LIKE_LINK = /^(https?:\/\/|www\.)\S+$|^[a-z0-9-]+(\.[a-z0-9-]+)+\/\S*$/i

export function parseSearch(input: string, ownHost?: string): SearchQuery {
  const text = input.trim()
  if (!LOOKS_LIKE_LINK.test(text)) return { kind: "name", text }
  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
  } catch {
    return { kind: "name", text }
  }
  const host = url.hostname.replace(/^www\./, "").toLowerCase()
  const own = ownHost?.replace(/^www\./, "").toLowerCase()
  if (own && host === own) {
    const path = url.pathname.match(/^\/feed\/([^/]+)\/?$/)
    const hash = url.hash.match(/^#figurinha-(.+)$/)
    const id = decodeURIComponent(path?.[1] ?? hash?.[1] ?? "")
    if (STICKER_ID.test(id)) return { kind: "sticker", id }
  }
  return { kind: "source", link: normalizeLink(text) }
}

/** Mesmo endereço escrito de jeitos diferentes vira um texto só: sem protocolo, www/m., query, # e barra no fim. */
export function normalizeLink(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[?#].*$/, "")
    .replace(/^(https?:\/\/)?(www\.|m\.)?/, "")
    .replace(/\/+$/, "")
    .slice(0, 300)
}

/**
 * Filtros do banco para o texto da busca: nome normalizado ou link de origem normalizado. `ownHost` é o host deste
 * site: só link dele vira "abrir a figurinha".
 */
export function searchFilters(
  input: string | null | undefined,
  ownHost?: string | null,
): {
  search: string | null
  sourceLink: string | null
  stickerId: string | null
} {
  const query = parseSearch((input ?? "").slice(0, 300), ownHost ?? undefined)
  if (query.kind === "sticker") return { search: null, sourceLink: null, stickerId: query.id }
  if (query.kind === "source") return { search: null, sourceLink: query.link || null, stickerId: null }
  return { search: normalizeSearch(query.text), sourceLink: null, stickerId: null }
}
