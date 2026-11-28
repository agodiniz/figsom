import { Suspense } from "react"
import { GallerySection, type GallerySearchParams } from "@/components/gallery/gallery-section"
import { GallerySkeleton } from "@/components/gallery/gallery-state"
import { Hero } from "@/components/home/hero"

export default function Home({ searchParams }: { searchParams: GallerySearchParams }) {
  return (
    <div className="pb-10">
      <Hero />
      <section className="mt-8" aria-labelledby="galeria-titulo">
        <h2 id="galeria-titulo" className="mb-4 text-lg font-semibold">
          Galeria
        </h2>
        <Suspense fallback={<GallerySkeleton />}>
          <GallerySection searchParams={searchParams} />
        </Suspense>
      </section>
    </div>
  )
}
