import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { ExploreHighlights } from "@/components/explore/explore-highlights"
import { ExploreTabs, ProfileResults, TagHeader, TagResults, type ExploreKind } from "@/components/explore/explore-results"
import { FeedExplore } from "@/components/feed/feed-explore"
import { FeedSearch } from "@/components/feed/feed-search"
import { GalleryMessage } from "@/components/gallery/gallery-state"
import { getCurrentUser } from "@/lib/auth"
import { isCategory } from "@/lib/categories"
import { searchProfiles, searchTags, tagCount } from "@/lib/explore-db"
import { searchFilters } from "@/lib/search-link"
import { readFeedViewer } from "@/lib/seen-stickers-server"
import { listStickers, listTrendingStickers } from "@/lib/stickers"
import { exploreCategories } from "@/lib/ranking"
import { categoryTag, normalizeTag, tagCategory } from "@/lib/tags"

export type GallerySearchParams = Promise<{ [key: string]: string | string[] | undefined }>

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value
}

function exploreKind(value: string | undefined): ExploreKind {
  return value === "perfis" || value === "tags" ? value : "figurinhas"
}

/**
 * O Explorar, como o do Instagram: sem busca, o mosaico das figurinhas; com busca (?q=), as abas Figurinhas, Perfis e
 * Tags (?tipo=); com ?tag=, as figurinhas da hashtag. O antigo ?categoria= vira a tag da categoria.
 */
export async function GallerySection({ searchParams }: { searchParams: GallerySearchParams }) {
  const params = await searchParams
  const legacyCategory = first(params.categoria)
  if (isCategory(legacyCategory)) redirect(`/explorar?tag=${categoryTag(legacyCategory)}`)

  const tag = normalizeTag(first(params.tag))
  if (tag) return <TagSection tag={tag} from={first(params.de) ?? null} />

  const query = (first(params.q) ?? "").trim().slice(0, 300)
  const kind = exploreKind(first(params.tipo))
  if (query && kind === "perfis") return <ProfileSection query={query} />
  if (query && kind === "tags") return <TagSearchSection query={query} />

  const host = (await headers()).get("host")?.replace(/:\d+$/, "")
  const { search, sourceLink, stickerId } = searchFilters(query, host)
  // Link de uma figurinha nossa colado na busca (ou compartilhado como /explorar?q=...): abre a figurinha.
  if (stickerId) redirect(`/feed/${stickerId}`)
  const filtering = Boolean(search || sourceLink)

  const viewer = await readFeedViewer()
  const [result, trending, categories] = await Promise.all([
    listStickers({ search, sourceLink, category: null, surface: "explorar", ...viewer }),
    filtering ? [] : listTrendingStickers(),
    filtering ? [] : exploreCategories(viewer.userId),
  ])
  if (result.error) {
    return (
      <GalleryMessage
        title="O Explorar não carregou."
        body="Tenta atualizar a página. Se o banco acabou de ser ligado, confere se a tabela stickers existe."
      />
    )
  }
  if (!result.databaseConfigured) {
    return (
      <GalleryMessage
        title="O Explorar ainda não está ligado a um banco."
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
      <FeedSearch query={query} kind={kind} />
      {query ? <ExploreTabs query={query} active="figurinhas" /> : <ExploreHighlights trending={trending} categories={categories} />}
      {result.stickers.length === 0 ? (
        <GalleryMessage
          title={sourceLink ? "Nenhuma figurinha feita com esse link." : `Nenhuma figurinha com “${query.slice(0, 60)}” no nome.`}
          body={sourceLink ? "Que tal criar uma com esse vídeo? Cola o link na hora de criar." : "Tenta outro nome. Ou cria uma nova."}
          action
        />
      ) : (
        <FeedExplore
          key={`${query}|${result.stickers[0]?.id ?? ""}`}
          stickers={result.stickers}
          nextCursor={result.nextCursor}
          query={query}
          search={false}
        />
      )}
    </>
  )
}

/** Aba "Perfis" da busca. */
async function ProfileSection({ query }: { query: string }) {
  const viewer = (await getCurrentUser())?.id ?? null
  const people = await searchProfiles(query, viewer)
  return (
    <>
      <FeedSearch query={query} kind="perfis" />
      <ExploreTabs query={query} active="perfis" />
      <ProfileResults people={people} query={query} />
    </>
  )
}

/** Aba "Tags" da busca. */
async function TagSearchSection({ query }: { query: string }) {
  const tags = await searchTags(query)
  return (
    <>
      <FeedSearch query={query} kind="tags" />
      <ExploreTabs query={query} active="tags" />
      <TagResults tags={tags} query={query} />
    </>
  )
}

/** /explorar?tag=: as figurinhas da hashtag (a categoria dela ou a #palavra no nome), em mosaico. */
async function TagSection({ tag, from }: { tag: string; from: string | null }) {
  const category = tagCategory(tag)
  const [result, count] = await Promise.all([
    listStickers({ search: null, category: null, tag, ...(await readFeedViewer()) }),
    tagCount(tag, category),
  ])
  return (
    <>
      <FeedSearch query="" />
      <TagHeader tag={tag} count={count} from={from} />
      {result.error ? (
        <GalleryMessage title="Essa hashtag não carregou." body="Tenta atualizar a página." />
      ) : result.stickers.length === 0 ? (
        <GalleryMessage title={`Nenhuma figurinha com #${tag} ainda.`} body="Publique uma com essa hashtag no nome." action />
      ) : (
        <FeedExplore
          key={`tag|${tag}|${result.stickers[0]?.id ?? ""}`}
          stickers={result.stickers}
          nextCursor={result.nextCursor}
          query=""
          tag={tag}
          search={false}
        />
      )}
    </>
  )
}
