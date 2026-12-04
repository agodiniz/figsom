import { Suspense } from "react"
import { GalleryGrid } from "@/components/gallery/gallery-grid"
import { GallerySkeleton } from "@/components/gallery/gallery-state"
import { FeedLink } from "@/components/home/feed-link"
import { readFeedViewer } from "@/lib/seen-stickers-server"
import { listStickers } from "@/lib/stickers"

/** Figurinhas mostradas na home (divisível por 2, 3 e 4 colunas). O resto, a busca e as categorias ficam em /feed. */
const HOME_STICKERS = 12

export function FeedSection() {
  return (
    <section className="mt-14" aria-labelledby="figurinhas">
      <h2 id="figurinhas" className="text-3xl font-bold tracking-tight sm:text-4xl">
        Figurinhas
      </h2>
      <p className="mt-2 mb-6 text-[#111B21]/70">Toque para assistir com som. Reaja, comente, receba no WhatsApp ou salve num pacote.</p>
      <Suspense fallback={<GallerySkeleton />}>
        <HomeStickers />
      </Suspense>
      <FeedLink />
    </section>
  )
}

async function HomeStickers() {
  // Com a conta e as vistas de quem pede, como no feed: a reação dela aparece e as já vistas ficam para depois.
  const { stickers, nextCursor } = await listStickers({ search: null, category: null, ...(await readFeedViewer()) }, HOME_STICKERS)
  if (stickers.length === 0) return <p className="text-[#111B21]/70">As figurinhas não carregaram agora. Tente pelo feed.</p>
  // Para o visitante, "Carregar mais" continua a mesma mistura aqui mesmo; quem está logado vai ao feed.
  return <GalleryGrid stickers={stickers} nextCursor={nextCursor} loadMoreForGuestsOnly />
}
