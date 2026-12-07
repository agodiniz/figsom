"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { DollarSignIcon } from "@/components/icons/custom"
import { DownloadIcon } from "@/components/icons/download"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { ResponsiveSheet } from "@/components/ui/responsive-sheet"
import { useFlagOn } from "@/hooks/use-flag-on"
import { track } from "@/lib/analytics"
import { authClient } from "@/lib/auth-client"
import { creditsHref } from "@/lib/bot-attribution"
import { CREDIT_PACKAGES, type CreditPackage } from "@/lib/credit-packages"
import { readCreditStatus, subscribeCreditStatus } from "@/lib/credit-status"
import { CREATE_OFFER_FLAG, CREATE_OFFER_ORIGIN, createQuota, type CreateQuota } from "@/lib/create-quota"
import { formatBRL } from "@/lib/format"
import { requestRecharge } from "@/lib/pending-pix"
import { savePendingSticker } from "@/lib/pending-sticker"
import { openConfirmPrompt } from "@/lib/phone-status"

/**
 * Cota do editor, lida do mesmo saldo do selo do topo (components/credits/credit-badge.tsx), que relê ao voltar à aba:
 * quem volta do WhatsApp depois de gastar a última grátis já vê a situação nova. A oferta de créditos só aparece com
 * a chave do PostHog ligada (CREATE_OFFER_FLAG).
 */
export function useCreateQuota(): { quota: CreateQuota; offer: boolean } {
  const { data, isPending } = authClient.useSession()
  const status = useSyncExternalStore(subscribeCreditStatus, readCreditStatus, () => null)
  const flagOn = useFlagOn(CREATE_OFFER_FLAG)
  const quota = createQuota({ pending: isPending, userId: data?.user.id ?? null }, status)
  return { quota, offer: flagOn && quota.kind === "empty" }
}

/** Manda o evento uma vez por montagem, quando `when` fica verdadeiro. */
function useTrackOnce(when: boolean, properties: Record<string, string | number | boolean | null>) {
  const sent = useRef(false)
  const props = useRef(properties)
  useEffect(() => {
    props.current = properties
  })
  useEffect(() => {
    if (!when || sent.current) return
    sent.current = true
    track("oferta_creditos_mostrada", props.current)
  }, [when])
}

function goBuy(
  router: ReturnType<typeof useRouter>,
  pack: CreditPackage,
  lugar: "criar_topo" | "criar_envio",
  stickerId?: string,
) {
  track("oferta_creditos_clicada", { lugar, pacote: pack.id, valor: pack.amountCents / 100 })
  if (stickerId) savePendingSticker(stickerId)
  requestRecharge(pack.id)
  router.push(creditsHref(CREATE_OFFER_ORIGIN))
}

/**
 * Linha no topo do editor: quantas grátis sobram, que a próxima usa crédito, que ativar o WhatsApp libera mais, ou,
 * sem grátis e sem saldo, a oferta de créditos antes de a pessoa gastar tempo criando.
 */
export function CreateQuotaBar() {
  const router = useRouter()
  const { quota, offer } = useCreateQuota()
  useTrackOnce(offer, {
    lugar: "criar_topo",
    motivo: "sem_gratis_sem_credito",
    tem_conta: true,
    whatsapp_confirmado: true,
  })

  if (quota.kind === "free") {
    return (
      <QuotaLine testId="quota-free">
        Hoje você ainda tem{" "}
        <strong className="tabular-nums">
          {quota.left} de {quota.perDay}
        </strong>{" "}
        {quota.perDay === 1 ? "figurinha grátis" : "figurinhas grátis"}.
      </QuotaLine>
    )
  }
  if (quota.kind === "credit") {
    return (
      <QuotaLine testId="quota-credit">
        Suas grátis de hoje acabaram. Esta vai usar <strong>1 crédito</strong> e chega sem selo. Saldo:{" "}
        <strong className="tabular-nums">{quota.balance}</strong>.
      </QuotaLine>
    )
  }
  if (quota.kind === "confirm") {
    return (
      <QuotaLine testId="quota-confirm" tone="warn">
        {quota.unlock > 0
          ? `Ative sua conta no WhatsApp e ganhe +${quota.unlock} figurinhas grátis por dia.`
          : "Ative sua conta no WhatsApp para usar suas grátis e seus créditos."}{" "}
        <button type="button" onClick={openConfirmPrompt} className="font-bold underline underline-offset-2">
          Ativar agora
        </button>
      </QuotaLine>
    )
  }
  if (quota.kind !== "empty" || !offer) return null

  const { pack } = quota
  return (
    <div data-testid="quota-offer" role="status" className="mt-4 rounded-[1.75rem] bg-[#103928] p-4 text-white sm:p-5">
      <p className="text-base font-bold">Suas figurinhas grátis de hoje acabaram.</p>
      <p className="mt-1 text-sm leading-relaxed text-white/75">
        Dá para criar agora, mas o WhatsApp só entrega com créditos. Com eles, a figurinha chega com som e sem selo.
        Amanhã você tem {quota.perDay} grátis de novo.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          data-testid="quota-offer-buy"
          onClick={() => goBuy(router, pack, "criar_topo")}
          className="inline-flex h-11 touch-manipulation items-center gap-1.5 rounded-full bg-[#25D366] px-4 text-sm font-bold text-[#103928] outline-none hover:bg-[#1ebe5d] focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
        >
          <AnimatedIcon icon={DollarSignIcon} size={16} />
          {pack.credits} créditos por {formatBRL(pack.amountCents / 100)}
        </button>
        <Link
          href={creditsHref(CREATE_OFFER_ORIGIN)}
          onClick={() => track("oferta_creditos_clicada", { lugar: "criar_topo", pacote: null, valor: null })}
          className="text-sm font-semibold text-white underline-offset-4 hover:underline"
        >
          Ver todos os pacotes
        </Link>
      </div>
    </div>
  )
}

function QuotaLine({ children, testId, tone = "info" }: { children: ReactNode; testId: string; tone?: "info" | "warn" }) {
  return (
    <p
      data-testid={testId}
      className={`mt-4 rounded-2xl px-3 py-2 text-sm leading-relaxed ${
        tone === "warn" ? "bg-[#FFF3D6] text-[#5c3d00]" : "bg-[#E6FFDA] text-[#103928]"
      }`}
    >
      {children}
    </p>
  )
}

/**
 * No lugar do link para o bot, quando a pessoa não tem grátis nem saldo: o bot só responderia "Amanhã tem mais". O
 * toque abre os pacotes; a compra guarda a figurinha e, paga, mostra o botão para recebê-la. Baixar o vídeo continua
 * livre.
 */
export function CreateOfferSheet({
  stickerId,
  perDay,
  pack,
  downloadHref,
  comSelo,
  className,
}: {
  stickerId: string
  perDay: number
  pack: CreditPackage
  downloadHref: string
  comSelo: boolean
  className: string
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  useTrackOnce(open, {
    lugar: "criar_envio",
    motivo: "sem_gratis_sem_credito",
    tem_conta: true,
    whatsapp_confirmado: true,
  })

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={setOpen}
      title="Suas grátis de hoje acabaram"
      description="Com créditos, ela chega com som e sem selo."
      trigger={
        <button type="button" data-testid="receive-needs-credits" className={className}>
          <WhatsappIcon className="size-6" />
          Receber no WhatsApp
        </button>
      }
    >
      <div className="grid gap-2" data-testid="create-offer-sheet">
        {CREDIT_PACKAGES.map((option) => {
          const main = option.id === pack.id
          return (
            <button
              key={option.id}
              type="button"
              data-testid={`create-offer-${option.id}`}
              onClick={() => goBuy(router, option, "criar_envio", stickerId)}
              className={`flex min-h-14 touch-manipulation items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition-colors ${
                main
                  ? "bg-[#25D366] text-[#103928] hover:bg-[#1ebe5d]"
                  : "bg-white text-[#111B21] ring-1 ring-[#111B21]/12 hover:ring-[#008069]/50"
              }`}
            >
              <span className="font-bold">{option.credits} créditos</span>
              <span className="font-semibold tabular-nums">{formatBRL(option.amountCents / 100)}</span>
            </button>
          )
        })}
        <p className="text-center text-xs leading-relaxed text-[#111B21]/60">
          Pague com Pix. Depois, é só tocar em &quot;Receber no WhatsApp&quot;. Créditos não expiram.
        </p>
        <a
          href={downloadHref}
          download="figurinha-com-audio-whatsapp.mp4"
          onClick={() => track("mp4_baixado", { botao: "oferta_creditos", com_selo: comSelo })}
          className="mt-1 inline-flex h-11 items-center justify-center gap-2 rounded-full text-sm font-semibold text-[#008069] underline-offset-4 hover:underline"
        >
          <AnimatedIcon icon={DownloadIcon} size={16} />
          Baixar o vídeo agora
        </a>
        <p className="text-center text-xs text-[#111B21]/60">Amanhã você tem {perDay} grátis de novo.</p>
      </div>
    </ResponsiveSheet>
  )
}
