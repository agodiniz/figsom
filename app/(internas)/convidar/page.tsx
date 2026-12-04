import type { Metadata } from "next"
import { Suspense } from "react"
import { notFound, redirect } from "next/navigation"
import { InviteCard } from "@/components/credits/invite-card"
import { getCurrentUser } from "@/lib/auth"
import { ACCOUNT_EXTRA_PER_DAY, INVITE_EXTRA, INVITE_EXTRA_MAX_PER_DAY } from "@/lib/free-quota"
import { inviteStats } from "@/lib/invites"
import { phoneStatus } from "@/lib/phone-confirmation"

// Página privada: lê a sessão e os convites na hora do pedido.
export const instant = false

export const metadata: Metadata = {
  title: "Convidar amigos · Figurinhas com áudio",
  robots: { index: false },
}

/**
 * Convite (sql/028_invites.sql): o link de quem convida, copiar ou mandar no Zap, quantos valeram e os extras de hoje.
 * Com o convite desligado (INVITE_EXTRA=0), a página não existe.
 */
export default function ConvidarPage() {
  if (INVITE_EXTRA <= 0) notFound()
  return (
    <div className="mx-auto max-w-xl py-6">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Convidar amigos</h1>
      <p className="mt-2 text-[#111B21]/70">
        Mande seu link para os amigos. Cada um que entrar te dá figurinhas grátis.
      </p>
      <Suspense fallback={<div className="mt-6 h-80 animate-pulse rounded-[2rem] bg-[#111B21]/8" />}>
        <Invite />
      </Suspense>
    </div>
  )
}

async function Invite() {
  const user = await getCurrentUser()
  if (!user) redirect("/entrar?volta=%2Fconvidar")
  const [stats, phone] = await Promise.all([
    inviteStats(user.id).catch(() => null),
    phoneStatus(user.id).catch(() => null),
  ])
  if (!stats) {
    return (
      <p role="alert" className="mt-6 rounded-2xl bg-[#FCF5EB] p-4 text-sm">
        Não deu para carregar o seu convite agora. Atualize a página.
      </p>
    )
  }
  return (
    <div className="mt-6">
      <InviteCard
        stats={stats}
        accountExtra={ACCOUNT_EXTRA_PER_DAY}
        perInvite={INVITE_EXTRA}
        maxPerDay={INVITE_EXTRA_MAX_PER_DAY}
        verified={phone?.verified ?? false}
      />
    </div>
  )
}
