import type { Metadata } from "next"
import { Suspense } from "react"
import { redirect } from "next/navigation"
import { Landing } from "@/components/home/landing"
import { getCurrentUser } from "@/lib/auth"
import { sessionEntryPath } from "@/lib/session-entry"

export const metadata: Metadata = {
  title: "Figurinhas com áudio para WhatsApp",
  alternates: { canonical: "/" },
}

/**
 * Quem não entrou vê a landing. Quem entrou vai para /criar (a home social ficou em /inicio).
 * O cookie da sessão também redireciona no next.config, antes da página; isto cobre a navegação
 * pelo app, quando o pedido chega aqui com a sessão conferida. A query segue junto.
 */
export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <HomeForViewer searchParams={searchParams} />
    </Suspense>
  )
}

async function HomeForViewer({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const user = await getCurrentUser()
  if (!user) return <Landing />
  const params = await searchParams
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") query.append(key, value)
    else if (Array.isArray(value)) for (const item of value) query.append(key, item)
  }
  const qs = query.toString()
  redirect(sessionEntryPath(qs ? `/?${qs}` : "/"))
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
