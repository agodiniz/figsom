import type { Metadata } from "next"
import { Suspense } from "react"
import { WhatsappConfirm } from "@/components/account/whatsapp-confirm"
import { PlanPerks } from "@/components/plan/plan-perks"
import { PlanStore } from "@/components/plan/plan-store"
import { appConfig } from "@/lib/app-config"
import { getCurrentUser } from "@/lib/auth"
import { displayPhone } from "@/lib/phone-code"
import { phoneStatus } from "@/lib/phone-confirmation"
import { pixProcessedBy, pixProvider } from "@/lib/pix"
import { planStatus } from "@/lib/plan"
import { PLAN_NAME } from "@/lib/plan-options"
import { botNumber } from "@/lib/whatsapp-bot"

// Lê a sessão e o plano na hora do pedido. Sem conta, mostra os preços; a conta só é pedida ao tocar numa opção.
export const instant = false

export const metadata: Metadata = {
  title: "Plano Ilimitado · Figurinhas com áudio",
  robots: { index: false },
}

export default function PlanoPage() {
  return (
    <div className="mx-auto max-w-xl py-6">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{PLAN_NAME}</h1>
      <p className="mt-2 text-[#111B21]/70">Mande figurinhas com som à vontade, sem esperar o dia seguinte.</p>
      <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-[2rem] bg-[#111B21]/8" />}>
        <Store />
      </Suspense>
    </div>
  )
}

async function Store() {
  const user = await getCurrentUser()
  const config = await appConfig()
  const enabled = pixProvider() !== null
  const [status, phone] = user
    ? await Promise.all([planStatus(user.id).catch(() => null), phoneStatus(user.id).catch(() => null)])
    : [null, null]

  return (
    <div className="mt-6 grid gap-5">
      {status?.active && status.until ? (
        <p data-testid="plan-active" className="rounded-2xl bg-[#E6FFDA] p-4 text-sm leading-relaxed text-[#103928]">
          Seu plano está ativo até <strong className="font-semibold">{day(status.until)}</strong>. Se renovar agora, o
          novo período começa quando este acabar.
        </p>
      ) : null}
      {phone && !phone.verified ? (
        <WhatsappConfirm initial={{ phone: displayPhone(phone.phone), verified: false }} botConfigured={botNumber() !== null} />
      ) : null}
      {enabled ? (
        <PlanStore signedIn={Boolean(user)} active={Boolean(status?.active)} plans={config.planos} />
      ) : (
        <p role="alert" className="rounded-2xl bg-[#FCF5EB] p-4 text-sm">
          A assinatura ainda não está ligada.
        </p>
      )}
      {user ? null : (
        <p className="rounded-2xl bg-white/60 p-4 text-sm leading-relaxed text-[#111B21]/75 ring-1 ring-[#111B21]/6">
          Para assinar, crie sua conta com o celular do seu WhatsApp e confirme o número no nosso bot. O plano vale para
          as figurinhas pedidas desse WhatsApp.
        </p>
      )}
      <PlanPerks envios={config.envios.plano} links={config.links.plano} />
      <p className="text-center text-xs leading-relaxed text-[#111B21]/55">
        Pagamento por Pix, processado {pixProcessedBy()}. Os limites valem por dia e viram à meia-noite de Brasília.
      </p>
    </div>
  )
}

function day(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })
}
