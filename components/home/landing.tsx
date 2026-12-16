import { CreditsSection } from "@/components/home/credits-section"
import { FeedSection } from "@/components/home/feed-section"
import { Hero } from "@/components/home/hero"
import { HowItWorks } from "@/components/home/how-it-works"
import { jsonLdScript, websiteJsonLd } from "@/lib/seo"
import { SITE_URL } from "@/lib/site-url"

/** A home de quem não entrou: apresenta o site, mostra figurinhas, explica e vende os créditos. */
export function Landing() {
  return (
    <>
      {/* Nome do site nos resultados do Google (schema.org WebSite). */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(websiteJsonLd(SITE_URL)) }} />
      <Hero />
      <FeedSection />
      <HowItWorks />
      <CreditsSection />
    </>
  )
}
