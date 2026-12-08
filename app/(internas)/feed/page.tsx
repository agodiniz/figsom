import type { Metadata } from "next"
import { Suspense } from "react"
import { FeedOpened } from "@/components/feed/feed-opened"
import { GallerySection, type GallerySearchParams } from "@/components/gallery/gallery-section"
import { GallerySkeleton } from "@/components/gallery/gallery-state"

export const metadata: Metadata = {
  title: "Feed · Figurinhas com áudio",
  description: "Figurinhas com som para ouvir, receber no WhatsApp ou salvar num pacote.",
}

export default function FeedPage({ searchParams }: { searchParams: GallerySearchParams }) {
  return (
    <section className="pt-2 pb-6" aria-labelledby="feed">
      <h1 id="feed" className="sr-only">
        Feed
      </h1>
      <FeedOpened surface="mosaico" />
      <Suspense fallback={<GallerySkeleton dense />}>
        <GallerySection searchParams={searchParams} />
      </Suspense>
    </section>
  )
}
