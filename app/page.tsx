import { Suspense } from "react"
import { Landing } from "@/components/home/landing"
import { OldFeedLinks } from "@/components/home/old-feed-links"
import { SignedInHome } from "@/components/home/signed-in-home"
import { getCurrentUser } from "@/lib/auth"

/**
 * A home muda com a sessão: quem entrou vê a home logada (o que aconteceu com a figurinha dela, tema do dia, amigos,
 * destaques, pacote do grupo e convite); quem não entrou vê a landing. A sessão é lida no pedido, então tudo fica atrás do Suspense.
 */
export default function Home() {
  return (
    <div>
      <OldFeedLinks />
      <Suspense fallback={<HomeSkeleton />}>
        <HomeForViewer />
      </Suspense>
    </div>
  )
}

async function HomeForViewer() {
  const user = await getCurrentUser()
  return user ? <SignedInHome user={user} /> : <Landing />
}

function HomeSkeleton() {
  return (
    <div aria-hidden="true" className="mx-auto grid max-w-2xl gap-6 py-6">
      <div className="h-9 w-44 animate-pulse rounded-full bg-[#111B21]/8" />
      <div className="h-64 animate-pulse rounded-[1.75rem] bg-[#111B21]/8" />
      <div className="h-36 animate-pulse rounded-[1.75rem] bg-[#111B21]/8" />
      <div className="h-28 animate-pulse rounded-[1.75rem] bg-[#111B21]/8" />
    </div>
  )
}
