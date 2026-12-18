/** Categorias fixas da galeria. O slug vai para o banco e para a URL (?categoria=). */
export const CATEGORIES = [
  { slug: "memes", label: "Memes" },
  { slug: "reacoes", label: "Reações" },
  { slug: "bom-dia", label: "Bom dia" },
  { slug: "amor", label: "Amor" },
  { slug: "futebol", label: "Futebol" },
  { slug: "musica", label: "Música" },
  { slug: "filmes-series", label: "Filmes e séries" },
  { slug: "desenhos", label: "Desenhos e anime" },
  { slug: "animais", label: "Animais" },
  { slug: "natal-acervo", label: "Natal" },
  { slug: "outros", label: "Outros" },
] as const

export type CategorySlug = (typeof CATEGORIES)[number]["slug"]

const LABELS = new Map<string, string>(CATEGORIES.map((c) => [c.slug, c.label]))

export function isCategory(value: unknown): value is CategorySlug {
  return typeof value === "string" && LABELS.has(value)
}

export function categoryLabel(slug: string | null | undefined) {
  return slug ? (LABELS.get(slug) ?? null) : null
}

export const MAX_SEARCH_LENGTH = 60

/** Texto da busca: minúsculas, sem acento e sem espaços repetidos. Vazio vira null. */
export function normalizeSearch(input: unknown): string | null {
  if (typeof input !== "string") return null
  const cleaned = input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
  if (!cleaned) return null
  return Array.from(cleaned).slice(0, MAX_SEARCH_LENGTH).join("")
}

/** Escapa % e _ para o LIKE tratar como texto. */
export function likePattern(search: string) {
  return `%${search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
}

/** Mesmo efeito de normalizeSearch dentro do Postgres, sem depender da extensão unaccent. */
export const SQL_ACCENTS_FROM = "áàâãäåéèêëíìîïóòôõöúùûüçñý"
export const SQL_ACCENTS_TO = "aaaaaaeeeeiiiiooooouuuucny"
