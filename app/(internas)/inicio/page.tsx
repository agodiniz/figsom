import type { Metadata } from "next"
import { Suspense } from "react"
import { redirect } from "next/navigation"
import { SignedInHome } from "@/components/home/signed-in-home"
import { getCurrentUser } from "@/lib/auth"

export const metadata: Metadata = {
  title: "Para você · Figurinhas com áudio",
  robots: { index: false },
}

/** A home social de quem entrou. `/` com sessão vai para /criar; esta página continua no menu. */
export default function InicioPage() {
  return (
    <Suspense fallback={<InicioSkeleton />}>
      <InicioForViewer />
    </Suspense>
  )
}

async function InicioForViewer() {
  const user = await getCurrentUser()
  if (!user) redirect("/entrar?volta=%2Finicio")
  return <SignedInHome user={user} />
}

function InicioSkeleton() {
  return (
    <div aria-hidden="true" className="mx-auto grid max-w-2xl gap-6 py-6">
      <div className="h-9 w-44 animate-pulse rounded-full bg-[#111B21]/8" />
      <div className="h-64 animate-pulse rounded-[1.75rem] bg-[#111B21]/8" />
      <div className="h-36 animate-pulse rounded-[1.75rem] bg-[#111B21]/8" />
      <div className="h-28 animate-pulse rounded-[1.75rem] bg-[#111B21]/8" />
    </div>
  )
}
