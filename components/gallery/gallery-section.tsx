import { GalleryFilters } from "@/components/gallery/gallery-filters"
import { GalleryGrid } from "@/components/gallery/gallery-grid"
import { GalleryMessage } from "@/components/gallery/gallery-state"
import { categoryLabel, isCategory, normalizeSearch } from "@/lib/categories"
import { listStickers } from "@/lib/stickers"

export type GallerySearchParams = Promise<{ [key: string]: string | string[] | undefined }>

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value
}

export async function GallerySection({ searchParams }: { searchParams: GallerySearchParams }) {
  const params = await searchParams
  const rawSearch = first(params.q) ?? ""
  const rawCategory = first(params.categoria)
  const category = isCategory(rawCategory) ? rawCategory : null
  const search = normalizeSearch(rawSearch)
  const filtering = Boolean(search || category)

  const result = await listStickers({ search, category })
  if (result.error) {
    return (
      <GalleryMessage
        title="A galeria não carregou."
        body="Tenta atualizar a página. Se o banco acabou de ser ligado, confere se a tabela stickers existe."
      />
    )
  }
  if (!result.databaseConfigured) {
    return (
      <GalleryMessage
        title="A galeria ainda não está ligada a um banco."
        body="Dá para criar e baixar sua figurinha do mesmo jeito. A publicação entra no ar quando o Neon estiver configurado."
        action
      />
    )
  }
  if (result.stickers.length === 0 && !filtering) {
    return (
      <GalleryMessage
        title="Nenhuma figurinha por aqui ainda."
        body="Quando alguém publicar, ela aparece neste grid. Quer ser a primeira?"
        action
      />
    )
  }

  const where = [
    search ? `com “${rawSearch.trim().slice(0, 60)}” no nome` : null,
    category ? `em ${categoryLabel(category)}` : null,
  ]
    .filter(Boolean)
    .join(" ")

  return (
    <>
      <GalleryFilters search={rawSearch.slice(0, 60)} category={category} />
      {result.stickers.length === 0 ? (
        <GalleryMessage
          title={`Nenhuma figurinha ${where}.`}
          body="Tenta outro nome ou outra categoria. Ou cria uma nova."
          action
        />
      ) : (
        <GalleryGrid
          key={`${search ?? ""}|${category ?? ""}|${result.stickers[0]?.id ?? ""}`}
          stickers={result.stickers}
          nextCursor={result.nextCursor}
          search={search}
          category={category}
        />
      )}
    </>
  )
}
