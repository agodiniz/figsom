import { CATEGORIES, categoryLabel, normalizeSearch, type CategorySlug } from "@/lib/categories"

/**
 * Hashtags do Explorar. Uma tag é uma categoria (#memes, #bomdia: o slug sem hífen) ou uma #palavra escrita no nome da
 * figurinha. Só letras sem acento, números e _: o texto vai para uma expressão regular no Postgres, então nada mais
 * passa.
 */
export const TAG_MAX = 40

export function normalizeTag(input: unknown): string | null {
  if (typeof input !== "string") return null
  const text = normalizeSearch(input.replace(/^#+/, ""))
  if (!text) return null
  const tag = text.replace(/[^a-z0-9_]/g, "").slice(0, TAG_MAX)
  return tag.length >= 2 ? tag : null
}

/** A tag de uma categoria: o slug sem hífen (bom-dia vira bomdia). */
export function categoryTag(slug: string) {
  return slug.replace(/-/g, "")
}

/** A categoria que a tag representa, se for uma. */
export function tagCategory(tag: string): CategorySlug | null {
  return CATEGORIES.find((category) => categoryTag(category.slug) === tag)?.slug ?? null
}

/** Tags das categorias que batem com o texto buscado (pela tag ou pelo nome da categoria). */
export function matchingCategoryTags(query: string): { tag: string; category: CategorySlug; label: string }[] {
  const tag = normalizeTag(query)
  const text = normalizeSearch(query.replace(/^#+/, ""))
  if (!tag && !text) return []
  return CATEGORIES.filter((category) => category.slug !== "outros")
    .filter((category) => {
      const own = categoryTag(category.slug)
      const label = normalizeSearch(category.label) ?? ""
      return (tag && own.includes(tag)) || (text && label.includes(text))
    })
    .map((category) => ({ tag: categoryTag(category.slug), category: category.slug, label: categoryLabel(category.slug) ?? category.label }))
}

/** /explorar?tag=<tag>: as figurinhas da tag. `de`: de onde foi aberta, para o feed_tag_aberta. */
export function tagPath(tag: string, de?: "busca" | "figurinha" | "cartao") {
  const params = new URLSearchParams({ tag })
  if (de) params.set("de", de)
  return `/explorar?${params.toString()}`
}
