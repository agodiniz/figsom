"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { DollarSignIcon } from "@/components/icons/custom"
import { DownloadIcon } from "@/components/icons/download"
import { ResponsiveSheet } from "@/components/ui/responsive-sheet"
import { useFlagOn } from "@/hooks/use-flag-on"
import { track } from "@/lib/analytics"
import { authClient } from "@/lib/auth-client"
import { creditsHref } from "@/lib/bot-attribution"
import { tagBotRequest } from "@/lib/bot-ref"
import { CREDIT_PACKAGES, type CreditPackage } from "@/lib/credit-packages"
import { readCreditStatus, subscribeCreditStatus } from "@/lib/credit-status"
import {
  cheapestPackage,
  CREATE_OFFER_FLAG,
  CREATE_OFFER_ORIGIN,
  createQuota,
  offerPackage,
  offerReason,
  PRICE_LINE_ORIGIN,
  quotaProps,
  type CreateQuota,
  type OfferReason,
} from "@/lib/create-quota"
import { countRequest, requestsToday, subscribeRequests } from "@/lib/daily-requests"
import { formatBRL } from "@/lib/format"
import { requestRecharge } from "@/lib/pending-pix"
import { savePendingSticker } from "@/lib/pending-sticker"
import { openConfirmPrompt } from "@/lib/phone-status"
import { readQuotaConfig } from "@/lib/quota-config"
import { soundStickerChatHref } from "@/lib/whatsapp-bot"

type Props = Record<string, string | number | boolean | null>

/**
 * Cota e oferta, lidas do saldo do selo do topo (relê ao voltar à aba) e da contagem de pedidos deste aparelho hoje
 * (lib/daily-requests.ts). A oferta só existe com a chave do PostHog ligada (CREATE_OFFER_FLAG).
 */
export function useCreateQuota() {
  const { data, isPending } = authClient.useSession()
  const status = useSyncExternalStore(subscribeCreditStatus, readCreditStatus, () => null)
  const requests = useSyncExternalStore(subscribeRequests, requestsToday, () => 0)
  const flagOn = useFlagOn(CREATE_OFFER_FLAG)
  const config = readQuotaConfig()
  const quota = createQuota({ pending: isPending, userId: data?.user.id ?? null }, status)
  const reason = flagOn ? offerReason(quota, requests, config.guestPerDay) : null
  const pack = offerPackage(status)
  const balance = status && data?.user && status.userId === data.user.id ? status.balance : 0
  return { quota, reason, flagOn, pack, config, balance, signedIn: Boolean(data?.user) }
}

/** Manda o evento uma vez por montagem, quando `when` fica verdadeiro. */
function useTrackOnce(when: boolean, properties: Props) {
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

/** Compra a partir da oferta. Sem conta, o cadastro volta direto para o Pix do pacote. */
function buy(
  router: ReturnType<typeof useRouter>,
  pack: CreditPackage,
  signedIn: boolean,
  props: Props,
  stickerId?: string,
) {
  track("oferta_creditos_clicada", { ...props, pacote: pack.id, valor: pack.amountCents / 100 })
  if (stickerId) savePendingSticker(stickerId)
  if (signedIn) {
    requestRecharge(pack.id)
    router.push(creditsHref(CREATE_OFFER_ORIGIN))
    return
  }
  const back = `/creditos?origem=${CREATE_OFFER_ORIGIN}&pacote=${pack.id}`
  router.push(`/cadastro?volta=${encodeURIComponent(back)}`)
}

/**
 * Todo botão que abre o bot com uma figurinha passa por aqui. Com motivo para oferecer créditos (sem grátis pelo
 * saldo da conta, ou o 2º pedido do dia neste aparelho sem conta), o toque abre a folha de créditos no lugar do
 * WhatsApp; a folha sempre deixa abrir o WhatsApp mesmo assim. Sem motivo, o link segue, com o código do PostHog
 * (lib/bot-ref.ts), e o pedido conta para hoje.
 *
 * `onOpen` roda quando o WhatsApp abre de verdade (para o evento bot_pedido_aberto de cada lugar). Quem chama põe
 * `sheet` na página.
 */
export function useBotRequest({
  stickerId,
  number,
  lugar,
  downloadHref,
  onOpen,
}: {
  stickerId: string | null
  number: string | null
  lugar: string
  downloadHref?: string
  onOpen?: () => void
}) {
  const { quota, reason, pack, config, signedIn } = useCreateQuota()
  const [open, setOpen] = useState(false)
  const props: Props = { lugar, motivo: reason, ...quotaProps(quota), pedidos_hoje: requestsToday() }

  function proceed(link: HTMLAnchorElement) {
    if (stickerId) tagBotRequest(link, stickerId, number)
    countRequest()
    onOpen?.()
  }

  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (reason && stickerId) {
      event.preventDefault()
      setOpen(true)
      track("oferta_creditos_mostrada", props)
      return
    }
    proceed(event.currentTarget)
  }

  const sheet =
    reason && stickerId ? (
      <CreditOfferSheet
        open={open}
        onOpenChange={setOpen}
        reason={reason}
        quota={quota}
        pack={pack}
        signedIn={signedIn}
        unlock={Math.max(0, config.accountPerDay - config.guestPerDay)}
        props={props}
        stickerId={stickerId}
        botHref={soundStickerChatHref(stickerId, number)}
        downloadHref={downloadHref}
        onAnyway={(link) => {
          track("oferta_creditos_ignorada", props)
          proceed(link)
          // Depois de o navegador seguir o link: fechar antes tiraria o link da página.
          window.setTimeout(() => setOpen(false), 0)
        }}
      />
    ) : null

  return { onClick, sheet, reason }
}

function CreditOfferSheet({
  open,
  onOpenChange,
  reason,
  quota,
  pack,
  signedIn,
  unlock,
  props,
  stickerId,
  botHref,
  downloadHref,
  onAnyway,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  reason: OfferReason
  quota: CreateQuota
  pack: CreditPackage
  signedIn: boolean
  unlock: number
  props: Props
  stickerId: string
  botHref: string | null
  downloadHref?: string
  onAnyway: (link: HTMLAnchorElement) => void
}) {
  const router = useRouter()
  const options = [...CREDIT_PACKAGES].sort((a, b) => a.amountCents - b.amountCents)
  const title = reason === "sem_cota_conta" ? "Suas grátis de hoje acabaram" : "Sua figurinha grátis de hoje já foi"

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description="Com créditos, chega com som, sem limite e sem selo."
      aboveWatch
    >
      <div className="grid gap-2" data-testid="credit-offer-sheet">
        {options.map((option) => {
          const main = option.id === pack.id
          return (
            <button
              key={option.id}
              type="button"
              data-testid={`credit-offer-${option.id}`}
              onClick={() => buy(router, option, signedIn, props, stickerId)}
              className={`flex min-h-14 touch-manipulation items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition-colors ${
                main
                  ? "bg-[#25D366] text-[#103928] hover:bg-[#1ebe5d]"
                  : "bg-white text-[#111B21] ring-1 ring-[#111B21]/12 hover:ring-[#008069]/50"
              }`}
            >
              <span className="font-bold">{option.credits} figurinhas</span>
              <span className="font-semibold tabular-nums">{formatBRL(option.amountCents / 100)}</span>
            </button>
          )
        })}
        <p className="text-center text-xs leading-relaxed text-[#111B21]/60">
          {signedIn
            ? "Pague com Pix. Créditos não expiram."
            : "Você cria a conta, paga com Pix e recebe esta figurinha. Créditos não expiram."}
        </p>

        {quota.kind === "guest" && unlock > 0 ? (
          <Link
            href={`/cadastro?volta=${encodeURIComponent(`/feed/${stickerId}`)}`}
            data-testid="credit-offer-account"
            onClick={() => track("oferta_creditos_clicada", { ...props, pacote: "conta_gratis", valor: 0 })}
            className="mt-1 rounded-2xl bg-[#E6FFDA] px-4 py-3 text-center text-sm font-semibold text-[#103928]"
          >
            Ou crie sua conta grátis e ganhe +{unlock} figurinhas hoje
          </Link>
        ) : null}
        {quota.kind === "confirm" && unlock > 0 ? (
          <button
            type="button"
            data-testid="credit-offer-confirm"
            onClick={() => {
              track("oferta_creditos_clicada", { ...props, pacote: "ativar_whatsapp", valor: 0 })
              onOpenChange(false)
              openConfirmPrompt()
            }}
            className="mt-1 rounded-2xl bg-[#E6FFDA] px-4 py-3 text-center text-sm font-semibold text-[#103928]"
          >
            Ou ative seu WhatsApp e ganhe +{unlock} figurinhas grátis hoje
          </button>
        ) : null}
        {quota.kind === "empty" ? (
          <p className="text-center text-xs text-[#111B21]/60">Amanhã você tem {quota.perDay} grátis de novo.</p>
        ) : null}

        {downloadHref ? (
          <a
            href={downloadHref}
            download="figurinha-com-audio-whatsapp.mp4"
            onClick={() => track("mp4_baixado", { botao: "oferta_creditos", com_selo: false })}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full text-sm font-semibold text-[#008069] underline-offset-4 hover:underline"
          >
            <AnimatedIcon icon={DownloadIcon} size={16} />
            Baixar o vídeo agora
          </a>
        ) : null}
        {botHref ? (
          <a
            href={botHref}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="credit-offer-anyway"
            onClick={(event) => onAnyway(event.currentTarget)}
            className="inline-flex h-10 items-center justify-center text-xs font-semibold text-[#111B21]/60 underline-offset-4 hover:underline"
          >
            Abrir o WhatsApp mesmo assim
          </a>
        ) : null}
      </div>
    </ResponsiveSheet>
  )
}

/**
 * Preço sempre à vista, embaixo do botão do WhatsApp: "Sem limite e sem selo: 30 figurinhas por R$ 4,99". Some para
 * quem tem saldo (mesmo com grátis sobrando hoje), enquanto a cota carrega e com a chave desligada.
 */
export function CreditPriceLine({ lugar, className = "" }: { lugar: string; className?: string }) {
  const { quota, flagOn, balance } = useCreateQuota()
  const show = flagOn && balance <= 0 && quota.kind !== "credit" && quota.kind !== "unknown"
  const pack = cheapestPackage()
  const props: Props = { lugar, motivo: "preco_fixo", ...quotaProps(quota) }
  useTrackOnce(show, props)
  if (!show) return null
  return (
    <p data-testid="credit-price-line" className={`text-center text-sm text-[#111B21]/65 ${className}`}>
      Sem limite e sem selo:{" "}
      <Link
        href={creditsHref(PRICE_LINE_ORIGIN)}
        onClick={() =>
          track("oferta_creditos_clicada", { ...props, pacote: pack.id, valor: pack.amountCents / 100 })
        }
        className="font-semibold text-[#008069] underline-offset-4 hover:underline"
      >
        {pack.credits} figurinhas por {formatBRL(pack.amountCents / 100)}
      </Link>
    </p>
  )
}

/**
 * Linha no topo do editor: quantas grátis sobram, que a próxima usa crédito, que ativar o WhatsApp libera mais, ou,
 * com motivo para oferecer (sem grátis na conta, ou a grátis de hoje deste aparelho já usada), a oferta de créditos
 * antes de a pessoa gastar tempo criando.
 */
export function CreateQuotaBar() {
  const router = useRouter()
  const { quota, reason, pack, config, signedIn } = useCreateQuota()
  const props: Props = { lugar: "criar_topo", motivo: reason, ...quotaProps(quota) }
  useTrackOnce(Boolean(reason), props)

  if (reason) {
    const unlock = Math.max(0, config.accountPerDay - config.guestPerDay)
    return (
      <div data-testid="quota-offer" role="status" className="mt-4 rounded-[1.75rem] bg-[#103928] p-4 text-white sm:p-5">
        <p className="text-base font-bold">
          {reason === "sem_cota_conta" ? "Suas figurinhas grátis de hoje acabaram." : "Sua figurinha grátis de hoje já foi."}
        </p>
        <p className="mt-1 text-sm leading-relaxed text-white/75">
          Dá para criar agora. Com créditos, ela chega no WhatsApp com som, sem limite e sem selo.
          {quota.kind === "empty" ? ` Amanhã você tem ${quota.perDay} grátis de novo.` : null}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="button"
            data-testid="quota-offer-buy"
            onClick={() => buy(router, pack, signedIn, props)}
            className="inline-flex h-11 touch-manipulation items-center gap-1.5 rounded-full bg-[#25D366] px-4 text-sm font-bold text-[#103928] outline-none hover:bg-[#1ebe5d] focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
          >
            <AnimatedIcon icon={DollarSignIcon} size={16} />
            {pack.credits} figurinhas por {formatBRL(pack.amountCents / 100)}
          </button>
          {quota.kind === "guest" && unlock > 0 ? (
            <Link
              href="/cadastro?volta=%2Fcriar"
              onClick={() => track("oferta_creditos_clicada", { ...props, pacote: "conta_gratis", valor: 0 })}
              className="text-sm font-semibold text-white underline-offset-4 hover:underline"
            >
              Ou crie a conta e ganhe +{unlock} grátis
            </Link>
          ) : quota.kind === "confirm" && unlock > 0 ? (
            <button
              type="button"
              onClick={() => {
                track("oferta_creditos_clicada", { ...props, pacote: "ativar_whatsapp", valor: 0 })
                openConfirmPrompt()
              }}
              className="text-sm font-semibold text-white underline-offset-4 hover:underline"
            >
              Ou ative o WhatsApp e ganhe +{unlock} grátis
            </button>
          ) : (
            <Link
              href={creditsHref(CREATE_OFFER_ORIGIN)}
              onClick={() => track("oferta_creditos_clicada", { ...props, pacote: null, valor: null })}
              className="text-sm font-semibold text-white underline-offset-4 hover:underline"
            >
              Ver todos os pacotes
            </Link>
          )}
        </div>
      </div>
    )
  }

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
  return null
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
