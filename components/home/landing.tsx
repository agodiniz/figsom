import { CreditsSection } from "@/components/home/credits-section"
import { FeedSection } from "@/components/home/feed-section"
import { Hero } from "@/components/home/hero"
import { HowItWorks } from "@/components/home/how-it-works"

/** A home de quem não entrou: apresenta o site, mostra figurinhas, explica e vende os créditos. */
export function Landing() {
  return (
    <>
      <Hero />
      <FeedSection />
      <HowItWorks />
      <CreditsSection />
    </>
  )
}
