import type { Metadata } from "next"
import { Suspense } from "react"
import { FollowListPage } from "@/components/profile/follow-list-page"

// Página dinâmica: o botão Seguir de cada linha depende de quem vê.
export const instant = false

export const metadata: Metadata = { title: "Seguidores · Figurinhas com áudio", robots: { index: false, follow: true } }

export default function Page({ params }: PageProps<"/perfil/[apelido]/seguidores">) {
  return (
    <Suspense fallback={<div className="mx-auto mt-4 h-60 max-w-2xl animate-pulse rounded-[2rem] bg-[#111B21]/8" />}>
      <FollowListPage params={params} which="seguidores" />
    </Suspense>
  )
}
