import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { redirect } from "next/navigation"
import { ReceivedList } from "@/components/feed/received-list"
import { getCurrentUser } from "@/lib/auth"
import { safeErrorMessage } from "@/lib/sanitize"
import { listReceived, markReceivedSeen } from "@/lib/shares-db"

// Lê a sessão e a caixa na hora do pedido.
export const instant = false

export const metadata: Metadata = { title: "Recebidas · Figurinhas com áudio", robots: { index: false, follow: false } }

/** Figurinhas que os amigos (quem se segue mutuamente) enviaram para a conta, das mais novas. Abrir marca como vistas. */
export default function RecebidasPage() {
  return (
    <section className="mx-auto max-w-xl pt-2 pb-6" aria-labelledby="recebidas">
      <h1 id="recebidas" className="text-2xl font-extrabold tracking-tight">
        Recebidas
      </h1>
      <p className="mt-1 text-sm text-[#111B21]/60">Figurinhas que seus amigos enviaram para você.</p>
      <Suspense fallback={<ReceivedSkeleton />}>
        <Received />
      </Suspense>
    </section>
  )
}

async function Received() {
  const user = await getCurrentUser()
  if (!user) redirect("/entrar?volta=%2Frecebidas")
  const page = await listReceived(user.id, null).catch((error) => {
    console.error("received page failed", safeErrorMessage(error))
    return null
  })
  if (!page) return <p className="mt-8 text-center text-sm text-[#111B21]/60">Não deu para carregar agora. Tenta atualizar a página.</p>
  // Depois de ler: as novas ainda aparecem marcadas nesta visita.
  await markReceivedSeen(user.id).catch(() => undefined)
  if (page.shares.length === 0) {
    return (
      <div className="mt-6 rounded-3xl border border-dashed border-[#008069]/30 bg-white px-5 py-10 text-center" data-testid="received-empty">
        <h2 className="text-lg font-semibold">Nada por aqui ainda.</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[#111B21]/70">
          Quando um amigo enviar uma figurinha para você pelo avião de papel, ela aparece aqui. Amigos são quem você segue e
          te segue de volta.
        </p>
        <Link
          href="/feed"
          className="mt-5 inline-flex h-11 items-center rounded-full bg-[#25D366] px-5 text-sm font-semibold text-[#111B21] hover:bg-[#1ebe5d]"
        >
          Ir para o feed
        </Link>
      </div>
    )
  }
  return <ReceivedList shares={page.shares} nextCursor={page.nextCursor} />
}

function ReceivedSkeleton() {
  return (
    <ul className="mt-4 grid gap-1" aria-hidden="true">
      {Array.from({ length: 5 }, (_, index) => (
        <li key={index} className="flex items-center gap-3 py-2">
          <div className="size-11 shrink-0 animate-pulse rounded-full bg-black/8" />
          <div className="grid flex-1 gap-1.5">
            <div className="h-3.5 w-2/3 animate-pulse rounded-full bg-black/8" />
            <div className="h-3 w-1/3 animate-pulse rounded-full bg-black/5" />
          </div>
          <div className="size-14 shrink-0 animate-pulse rounded-2xl bg-black/6" />
        </li>
      ))}
    </ul>
  )
}
