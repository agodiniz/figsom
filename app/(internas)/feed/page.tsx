import type { Metadata } from "next"
import { Suspense } from "react"
import { FeedOpened } from "@/components/feed/feed-opened"
import { GallerySection, type GallerySearchParams } from "@/components/gallery/gallery-section"
import { GallerySkeleton } from "@/components/gallery/gallery-state"

export const metadata: Metadata = {
  title: "Figurinhas com áudio para WhatsApp · Feed",
  description:
    "Milhares de figurinhas com som para WhatsApp: memes, reações, bom dia, futebol e muito mais. Ouça e receba grátis no seu WhatsApp.",
  // A busca (?q=) não vira página própria no Google: todas apontam para o feed.
  alternates: { canonical: "/feed" },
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
