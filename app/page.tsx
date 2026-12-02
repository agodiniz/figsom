import { CreditsSection } from "@/components/home/credits-section"
import { Hero } from "@/components/home/hero"
import { HowItWorks } from "@/components/home/how-it-works"
import { OldFeedLinks } from "@/components/home/old-feed-links"

export default function Home() {
  return (
    <div>
      <OldFeedLinks />
      <Hero />
      <HowItWorks />
      <CreditsSection />
    </div>
  )
}
