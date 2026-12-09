import type { Metadata } from "next"
import { Suspense } from "react"
import { FeedOpened } from "@/components/feed/feed-opened"
import { PullToRefresh } from "@/components/layout/pull-to-refresh"
import { GallerySection, type GallerySearchParams } from "@/components/gallery/gallery-section"
import { GallerySkeleton } from "@/components/gallery/gallery-state"

export const metadata: Metadata = {
  title: "Explorar figurinhas com áudio para WhatsApp",
  description:
    "Busque figurinhas com som para WhatsApp por nome, perfil ou hashtag: memes, reações, bom dia, futebol e muito mais.",
  // A busca (?q=) não vira página própria no Google: todas apontam para o Explorar.
  alternates: { canonical: "/explorar" },
}

/** O Explorar, como o do Instagram: mosaico das figurinhas e busca de figurinhas, perfis e hashtags. */
export default function ExplorarPage({ searchParams }: { searchParams: GallerySearchParams }) {
  return (
    <section className="pt-2 pb-6" aria-labelledby="explorar">
      <h1 id="explorar" className="sr-only">
        Explorar
      </h1>
      <FeedOpened surface="mosaico" />
      <PullToRefresh surface="mosaico">
        <Suspense fallback={<GallerySkeleton dense />}>
          <GallerySection searchParams={searchParams} />
        </Suspense>
      </PullToRefresh>
    </section>
  )
}
