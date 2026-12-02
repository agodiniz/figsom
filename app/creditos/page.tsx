import type { Metadata } from "next"
import { Suspense } from "react"
import Link from "next/link"
import { redirect } from "next/navigation"
import { CreditPerks, CreditStore } from "@/components/credits/credit-store"
import { CreditWallet } from "@/components/credits/credit-wallet"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { ChevronLeftIcon } from "@/components/icons/chevron-left"
import { pixProvider, pixProcessedBy } from "@/lib/pix"
import { getCurrentUser } from "@/lib/auth"
import { creditBalance, freeToday } from "@/lib/credits"

// Página privada: lê a sessão e o saldo na hora do pedido.
export const instant = false

export const metadata: Metadata = {
  title: "Créditos · Figurinhas com áudio",
  robots: { index: false },
}

export default function CreditosPage() {
  return (
    <div className="mx-auto max-w-xl py-6">
      <Link
        href="/pacotes"
        className="-ml-2 inline-flex h-10 items-center gap-1 rounded-full px-2 text-sm font-semibold text-[#008069] hover:bg-[#008069]/8"
      >
        <AnimatedIcon icon={ChevronLeftIcon} size={16} />
        Meus pacotes
      </Link>
      <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Comprar créditos</h1>
      <p className="mt-2 text-[#111B21]/70">
        1 crédito = 1 figurinha com som entregue pelo bot no WhatsApp. Quanto mais créditos, mais barata sai cada uma.
      </p>
      <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-[2rem] bg-[#111B21]/8" />}>
        <Store />
      </Suspense>
    </div>
  )
}

async function Store() {
  const user = await getCurrentUser()
  if (!user) redirect("/entrar?volta=%2Fcreditos")
  const [balance, free] = await Promise.all([
    creditBalance(user.id).catch(() => null),
    freeToday(user.id).catch(() => null),
  ])
  const enabled = pixProvider() !== null

  return (
    <div className="mt-6 grid gap-5">
      <CreditWallet balance={balance} free={free} />

      <h2 className="mt-2 text-xl font-bold tracking-tight">Quantos créditos você quer?</h2>
      {enabled ? (
        <CreditStore />
      ) : (
        <p role="alert" className="rounded-2xl bg-[#FCF5EB] p-4 text-sm">
          A compra de créditos ainda não está ligada.
        </p>
      )}

      <CreditPerks />
      <p className="text-center text-xs leading-relaxed text-[#111B21]/55">
        Pagamento por Pix, processado {pixProcessedBy()}. Créditos não expiram.
      </p>
    </div>
  )
}
