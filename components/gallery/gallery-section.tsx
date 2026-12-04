import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { FeedExplore } from "@/components/feed/feed-explore"
import { FeedSearch } from "@/components/feed/feed-search"
import { GalleryMessage } from "@/components/gallery/gallery-state"
import { searchFilters } from "@/lib/search-link"
import { readSeenStickers } from "@/lib/seen-stickers-server"
import { listStickers } from "@/lib/stickers"

export type GallerySearchParams = Promise<{ [key: string]: string | string[] | undefined }>

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value
}

export async function GallerySection({ searchParams }: { searchParams: GallerySearchParams }) {
  const params = await searchParams
  const query = (first(params.q) ?? "").trim().slice(0, 300)
  const host = (await headers()).get("host")?.replace(/:\d+$/, "")
  const { search, sourceLink, stickerId } = searchFilters(query, host)
  // Link de uma figurinha nossa colado na busca (ou compartilhado como /feed?q=...): abre a figurinha.
  if (stickerId) redirect(`/feed/${stickerId}`)
  const filtering = Boolean(search || sourceLink)

  const result = await listStickers({ search, sourceLink, category: null, seen: await readSeenStickers() })
  if (result.error) {
    return (
      <GalleryMessage
        title="O feed não carregou."
        body="Tenta atualizar a página. Se o banco acabou de ser ligado, confere se a tabela stickers existe."
      />
    )
  }
  if (!result.databaseConfigured) {
    return (
      <GalleryMessage
        title="O feed ainda não está ligado a um banco."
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

  return (
    <>
      {result.stickers.length === 0 ? (
        <>
          <FeedSearch query={query} />
          <GalleryMessage
            title={sourceLink ? "Nenhuma figurinha feita com esse link." : `Nenhuma figurinha com “${query.slice(0, 60)}” no nome.`}
            body={sourceLink ? "Que tal criar uma com esse vídeo? Cola o link na hora de criar." : "Tenta outro nome. Ou cria uma nova."}
            action
          />
        </>
      ) : (
        <FeedExplore
          key={`${query}|${result.stickers[0]?.id ?? ""}`}
          stickers={result.stickers}
          nextCursor={result.nextCursor}
          query={query}
        />
      )}
    </>
  )
}
