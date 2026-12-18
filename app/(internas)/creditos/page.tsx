import type { Metadata } from "next"
import { Suspense } from "react"
import { CreditPerks, CreditRule, CreditStore } from "@/components/credits/credit-store"
import { CreditWallet } from "@/components/credits/credit-wallet"
import { pixProvider, pixProcessedBy } from "@/lib/pix"
import { getCurrentUser } from "@/lib/auth"
import { creditBalance, freeToday } from "@/lib/credits"
import { WhatsappConfirm } from "@/components/account/whatsapp-confirm"
import { phoneStatus } from "@/lib/phone-confirmation"
import { displayPhone } from "@/lib/phone-code"
import { botNumber } from "@/lib/whatsapp-bot"

// Lê a sessão e o saldo na hora do pedido. Sem conta, mostra os preços; a conta só é pedida ao tocar num pacote.
export const instant = false

export const metadata: Metadata = {
  title: "Créditos · Figurinhas com áudio",
  robots: { index: false },
}

export default function CreditosPage() {
  return (
    <div className="mx-auto max-w-xl py-6">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Comprar créditos</h1>
      <p className="mt-2 text-[#111B21]/70">
        1 crédito = 1 figurinha com som entregue pelo bot no WhatsApp, <strong className="font-semibold text-[#111B21]">sem marca
        d&apos;água</strong>. Quanto mais créditos, mais barata sai cada uma.
      </p>
      <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-[2rem] bg-[#111B21]/8" />}>
        <Store />
      </Suspense>
    </div>
  )
}

async function Store() {
  const user = await getCurrentUser()
  const enabled = pixProvider() !== null
  if (!user) {
    return (
      <div className="mt-6 grid gap-5">
        <CreditRule />
        <h2 className="mt-2 text-xl font-bold tracking-tight">Quantos créditos você quer?</h2>
        {enabled ? (
          <CreditStore signedIn={false} />
        ) : (
          <p role="alert" className="rounded-2xl bg-[#FCF5EB] p-4 text-sm">
            A compra de créditos ainda não está ligada.
          </p>
        )}
        <p className="rounded-2xl bg-white/60 p-4 text-sm leading-relaxed text-[#111B21]/75 ring-1 ring-[#111B21]/6">
          Para pagar, crie sua conta com o celular do seu WhatsApp e confirme o número no nosso bot. Os créditos valem
          para as figurinhas pedidas desse WhatsApp.
        </p>
        <CreditPerks />
        <p className="text-center text-xs leading-relaxed text-[#111B21]/55">
          Pagamento por Pix, processado {pixProcessedBy()}. Créditos não expiram.
        </p>
      </div>
    )
  }
  const [balance, free, phone] = await Promise.all([
    creditBalance(user.id).catch(() => null),
    freeToday(user.id).catch(() => null),
    phoneStatus(user.id).catch(() => null),
  ])
  const confirm = phone ? (
    <WhatsappConfirm initial={{ phone: displayPhone(phone.phone), verified: phone.verified }} botConfigured={botNumber() !== null} />
  ) : null

  return (
    <div className="mt-6 grid gap-5">
      {/* Sem confirmação, o aviso vem antes do saldo: o bot manda para cá quem ainda não confirmou. */}
      {confirm && !phone?.verified ? confirm : null}
      <CreditWallet balance={balance} free={free} />
      {confirm && phone?.verified ? confirm : null}

      <h2 className="mt-2 text-xl font-bold tracking-tight">Quantos créditos você quer?</h2>
      {enabled ? (
        <CreditStore signedIn />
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
