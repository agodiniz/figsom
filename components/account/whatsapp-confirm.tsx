"use client"

import { TriangleAlert } from "lucide-react"
import { WhatsappConfirmPanel } from "@/components/account/whatsapp-confirm-panel"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { usePhoneState } from "@/hooks/use-phone-status"

type Status = { phone: string | null; verified: boolean }

/**
 * Bloco dos Créditos (a Carteira usa a faixa do topo). O bot manda para lá quem ainda não confirmou o número, então,
 * sem confirmação, ele vem antes do saldo; depois, vira uma linha. O estado vem de lib/phone-status.ts, o mesmo
 * do modal da entrada: o servidor só dá o primeiro desenho.
 */
export function WhatsappConfirm({ initial, botConfigured }: { initial: Status; botConfigured: boolean }) {
  const state = usePhoneState()
  const verified = state.verified ?? initial.verified
  const phone = state.verified === null ? initial.phone : state.phone

  if (verified) {
    return (
      <p className="flex items-center gap-2 rounded-2xl bg-[#E6FFDA] px-4 py-3 text-sm text-[#103928]">
        <WhatsappIcon className="size-5 shrink-0 text-[#1DAA61]" />
        <span>
          Conta ativada no WhatsApp{phone ? <>: <strong className="tabular-nums">{phone}</strong></> : null}.
        </span>
      </p>
    )
  }

  return (
    <section
      id="confirmar"
      aria-labelledby="confirm-whatsapp"
      data-testid="whatsapp-confirm"
      className="grid scroll-mt-24 gap-4 rounded-[1.75rem] bg-[#FFF8E6] p-5 ring-2 ring-[#F5B400]/40"
    >
      <div className="grid gap-1">
        <h2 id="confirm-whatsapp" className="flex items-center gap-2 text-lg leading-tight font-bold">
          <TriangleAlert className="size-5 shrink-0 text-[#B37400]" aria-hidden="true" />
          Ative sua conta no WhatsApp
        </h2>
        <p className="text-sm leading-relaxed text-[#111B21]/75">
          Falta um passo: confirmar que este número é seu. Sem isso, o bot não reconhece sua conta. Leva uns 10 segundos e é uma vez só.
        </p>
      </div>
      {botConfigured ? (
        <WhatsappConfirmPanel />
      ) : (
        <p className="text-sm text-[#111B21]/60">O bot do WhatsApp ainda não está configurado.</p>
      )}
    </section>
  )
}
