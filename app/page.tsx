import { Suspense } from "react"
import { GallerySection, type GallerySearchParams } from "@/components/gallery/gallery-section"
import { GallerySkeleton } from "@/components/gallery/gallery-state"
import { Hero } from "@/components/home/hero"
import { CreditsSection } from "@/components/home/credits-section"
import { HowItWorks } from "@/components/home/how-it-works"

export default function Home({ searchParams }: { searchParams: GallerySearchParams }) {
  return (
    <div>
      <Hero />
      <section className="mt-14" aria-labelledby="galeria-titulo">
        <h2 id="galeria-titulo" className="scroll-mt-20 text-3xl font-bold tracking-tight sm:text-4xl">
          Galeria
        </h2>
        <p className="mt-2 mb-6 text-[#111B21]/70">Toque para ouvir. Receba no WhatsApp ou salve num pacote.</p>
        <Suspense fallback={<GallerySkeleton />}>
          <GallerySection searchParams={searchParams} />
        </Suspense>
      </section>
      <HowItWorks />
      <CreditsSection />
    </div>
  )
}
