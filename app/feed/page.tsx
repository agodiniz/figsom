import type { Metadata } from "next"
import { Suspense } from "react"
import { GallerySection, type GallerySearchParams } from "@/components/gallery/gallery-section"
import { GallerySkeleton } from "@/components/gallery/gallery-state"

export const metadata: Metadata = {
  title: "Feed · Figurinhas com áudio",
  description: "Figurinhas com som para ouvir, receber no WhatsApp ou salvar num pacote.",
}

export default function FeedPage({ searchParams }: { searchParams: GallerySearchParams }) {
  return (
    <section className="py-6" aria-labelledby="feed">
      <h1 id="feed" className="text-3xl font-bold tracking-tight sm:text-4xl">
        Feed
      </h1>
      <p className="mt-2 mb-4 text-[#111B21]/70">Toque para ouvir. Receba no WhatsApp ou salve num pacote.</p>
      <Suspense fallback={<GallerySkeleton />}>
        <GallerySection searchParams={searchParams} />
      </Suspense>
    </section>
  )
}
