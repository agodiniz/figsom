import { io } from "next/cache"
import { limitAppRead, readAppViewer } from "@/lib/app-api"
import { json } from "@/lib/pack-api"
import { exploreCategories } from "@/lib/ranking"
import { searchFilters } from "@/lib/search-link"
import { listStickers, listTrendingStickers } from "@/lib/stickers"
import { normalizeTag, tagCategory } from "@/lib/tags"
import { tagCount } from "@/lib/explore-db"

/**
 * GET ?q=|tag=&cursor=: o Explorar do app nativo, como o /explorar. A primeira página traz também o topo da tela:
 * sem filtro, "Em alta agora" e as categorias; com tag, quantas figurinhas ela tem.
 */
export async function GET(request: Request) {
  await io()
  const limited = await limitAppRead(request)
  if (limited) return limited
  const url = new URL(request.url)
  const cursor = url.searchParams.get("cursor")
  const tag = normalizeTag(url.searchParams.get("tag"))
  if (url.searchParams.get("tag") && !tag) return json({ error: "Essa hashtag não existe." }, 404)
  const { search, sourceLink } = tag ? { search: null, sourceLink: null } : searchFilters(url.searchParams.get("q"), url.hostname)
  const viewer = await readAppViewer(request)
  const top = !cursor && !tag && !search && !sourceLink
  const [page, trending, categories, count] = await Promise.all([
    listStickers({ search, sourceLink, tag, category: null, cursor, surface: "explorar", ...viewer }),
    top ? listTrendingStickers() : undefined,
    top ? exploreCategories(viewer.userId) : undefined,
    tag && !cursor ? tagCount(tag, tagCategory(tag)) : undefined,
  ])
  if (page.error || !page.databaseConfigured) return json({ error: page.error ?? "O Explorar está fora do ar." }, 503)
  return json({ stickers: page.stickers, nextCursor: page.nextCursor, trending, categories, count })
}
