import { Suspense } from "react"
import Link from "next/link"
import { GalleryGrid } from "@/components/gallery/gallery-grid"
import { GallerySkeleton } from "@/components/gallery/gallery-state"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { ClapIcon } from "@/components/icons/clap"
import { Button } from "@/components/ui/button"
import { listStickers } from "@/lib/stickers"

/** Figurinhas mostradas na home (divisível por 2, 3 e 4 colunas). O resto, a busca e as categorias ficam em /feed. */
const HOME_STICKERS = 12

export function FeedSection() {
  return (
    <section className="mt-14" aria-labelledby="figurinhas">
      <h2 id="figurinhas" className="text-3xl font-bold tracking-tight sm:text-4xl">
        Figurinhas
      </h2>
      <p className="mt-2 mb-6 text-[#111B21]/70">Toque para ouvir. Receba no WhatsApp ou salve num pacote.</p>
      <Suspense fallback={<GallerySkeleton />}>
        <HomeStickers />
      </Suspense>
      <div className="mt-6 flex justify-center">
        <Button asChild variant="outline" className="h-12 px-6 text-base">
          <Link href="/feed">
            Ver todas no feed
            <AnimatedIcon icon={ClapIcon} />
          </Link>
        </Button>
      </div>
    </section>
  )
}

async function HomeStickers() {
  const { stickers, nextCursor } = await listStickers({ search: null, category: null }, HOME_STICKERS)
  if (stickers.length === 0) return <p className="text-[#111B21]/70">As figurinhas não carregaram agora. Tente pelo feed.</p>
  // "Carregar mais" continua a mesma mistura aqui mesmo, sem precisar ir ao feed (nem ter conta).
  return <GalleryGrid stickers={stickers} nextCursor={nextCursor} />
}
