"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react"
import { WhatsappEntrySheet } from "@/components/auth/whatsapp-entry"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { DollarSignIcon } from "@/components/icons/custom"
import { DownloadIcon } from "@/components/icons/download"
import { ResponsiveSheet } from "@/components/ui/responsive-sheet"
import { useFlagOn } from "@/hooks/use-flag-on"
import { track } from "@/lib/analytics"
import { authClient } from "@/lib/auth-client"
import { tagBotRequest } from "@/lib/bot-ref"
import { readCreditStatus, subscribeCreditStatus } from "@/lib/credit-status"
import {
  CREATE_OFFER_FLAG,
  createQuota,
  offerReason,
  quotaProps,
  type CreateQuota,
  type OfferReason,
} from "@/lib/create-quota"
import { countRequest, requestsToday, subscribeRequests } from "@/lib/daily-requests"
import { formatBRL } from "@/lib/format"
import { savePendingSticker } from "@/lib/pending-sticker"
import { openConfirmPrompt } from "@/lib/phone-status"
import { PLAN_LABEL, PLAN_NAME, PLAN_OPTIONS, planHref } from "@/lib/plan-options"
import { readQuotaConfig } from "@/lib/quota-config"
import { soundStickerChatHref } from "@/lib/whatsapp-bot"
import { whatsappEntryEnabled } from "@/lib/whatsapp-entry"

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
  return { quota, reason, flagOn, config, signedIn: Boolean(data?.user) }
}

/** Manda o evento uma vez por montagem, quando `when` fica verdadeiro. */
function useTrackOnce(event: "oferta_mostrada" | "preco_mostrado", when: boolean, properties: Props) {
  const sent = useRef(false)
  const props = useRef(properties)
  useEffect(() => {
    props.current = properties
  })
  useEffect(() => {
    if (!when || sent.current) return
    sent.current = true
    track(event, props.current)
  }, [event, when])
}

/** O plano mais barato, para a linha de preço. */
function cheapest(planos: ReturnType<typeof readQuotaConfig>["planos"]) {
  return Math.min(...PLAN_OPTIONS.map((option) => planos[option].valor))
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
  claim,
  onOpen,
}: {
  stickerId: string | null
  number: string | null
  lugar: string
  downloadHref?: string
  /** Segredo da figurinha publicada sem conta, para ela ir para a conta criada aqui. */
  claim?: string | null
  onOpen?: () => void
}) {
  const { quota, reason, config, signedIn } = useCreateQuota()
  const [open, setOpen] = useState(false)
  // Cadastro pelo WhatsApp: sem conta, "Receber" abre a folha de entrada no lugar do WhatsApp.
  const [entryOpen, setEntryOpen] = useState(false)
  const needsAccount = whatsappEntryEnabled() && quota.kind === "guest" && Boolean(stickerId)
  const props: Props = { ponto: "limite_envio", lugar, motivo: reason, ...quotaProps(quota), pedidos_hoje: requestsToday() }

  function proceed(link: HTMLAnchorElement) {
    if (stickerId) tagBotRequest(link, stickerId, number)
    countRequest()
    onOpen?.()
  }

  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (needsAccount) {
      event.preventDefault()
      setEntryOpen(true)
      return
    }
    if (reason && stickerId) {
      event.preventDefault()
      setOpen(true)
      track("oferta_mostrada", props)
      return
    }
    proceed(event.currentTarget)
  }

  const offerSheet =
    reason && stickerId ? (
      <CreditOfferSheet
        open={open}
        onOpenChange={setOpen}
        reason={reason}
        quota={quota}
        signedIn={signedIn}
        accountPerDay={config.accountPerDay}
        planos={config.planos}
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

  // A folha de entrada continua montada depois que a sessão chega, para mostrar "Conta ativada!".
  const sheet =
    stickerId && (needsAccount || entryOpen) ? (
      <WhatsappEntrySheet
        open={entryOpen}
        onOpenChange={setEntryOpen}
        returnTo={`/feed/${stickerId}`}
        stickerId={stickerId}
        claim={claim}
        place={lugar}
        haveAccountHref={`/entrar?volta=${encodeURIComponent(`/feed/${stickerId}`)}`}
      />
    ) : (
      offerSheet
    )

  return { onClick, sheet, reason }
}

function CreditOfferSheet({
  open,
  onOpenChange,
  reason,
  quota,
  signedIn,
  accountPerDay,
  planos,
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
  signedIn: boolean
  accountPerDay: number
  planos: ReturnType<typeof readQuotaConfig>["planos"]
  props: Props
  stickerId: string
  botHref: string | null
  downloadHref?: string
  onAnyway: (link: HTMLAnchorElement) => void
}) {
  const router = useRouter()
  // Sem o WhatsApp confirmado, a saída grátis é confirmar: ela vem antes dos planos, que perdem o destaque.
  const confirmFirst = quota.kind === "confirm"
  // No segundo_pedido o site só sabe que o aparelho abriu o WhatsApp, não que a mensagem foi enviada.
  const title = reason === "sem_cota_conta" ? "Seus envios de hoje acabaram" : "Você já pediu o grátis de hoje"
  const description =
    reason === "sem_cota_conta"
      ? `Com o ${PLAN_NAME}, você continua mandando hoje mesmo.`
      : "Se não chegou, abra o WhatsApp e aperte enviar."

  function subscribe(option: (typeof PLAN_OPTIONS)[number]) {
    track("oferta_clicada", { ...props, opcao: option })
    savePendingSticker(stickerId)
    const target = `${planHref("limite_envio")}&opcao=${option}`
    router.push(signedIn ? target : `/cadastro?volta=${encodeURIComponent(target)}`)
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      wrap
      aboveWatch
    >
      <div className="grid gap-2" data-testid="credit-offer-sheet">
        {confirmFirst ? (
          <>
            <button
              type="button"
              data-testid="credit-offer-confirm"
              onClick={() => {
                track("convite_conta_clicado", { ...props })
                onOpenChange(false)
                openConfirmPrompt()
              }}
              className="min-h-14 touch-manipulation rounded-2xl bg-[#25D366] px-4 py-3 text-center font-bold text-[#103928] transition-colors hover:bg-[#1ebe5d]"
            >
              Confirmar WhatsApp e mandar até {accountPerDay} por dia
            </button>
            <p className="mt-1 text-center text-xs text-[#111B21]/60">É grátis. Ou assine o {PLAN_NAME}:</p>
          </>
        ) : null}
        {PLAN_OPTIONS.map((option) => (
          <button
            key={option}
            type="button"
            data-testid={`plan-offer-${option}`}
            onClick={() => subscribe(option)}
            className={`flex min-h-14 touch-manipulation items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition-colors ${
              option === "mensal" && !confirmFirst
                ? "bg-[#25D366] text-[#103928] hover:bg-[#1ebe5d]"
                : "bg-white text-[#111B21] ring-1 ring-[#111B21]/12 hover:ring-[#008069]/50"
            }`}
          >
            <span className="font-bold">
              {PLAN_LABEL[option]} · {planos[option].dias} dias
            </span>
            <span className="font-semibold tabular-nums">{formatBRL(planos[option].valor / 100)}</span>
          </button>
        ))}
        <p className="text-center text-xs leading-relaxed text-[#111B21]/60">
          {signedIn ? "Pague com Pix. Não renova sozinho." : "Você cria a conta e paga com Pix. Não renova sozinho."}
        </p>

        {quota.kind === "guest" ? (
          <Link
            href={`/cadastro?volta=${encodeURIComponent(`/feed/${stickerId}`)}`}
            data-testid="credit-offer-account"
            onClick={() => track("convite_conta_clicado", { ...props })}
            className="mt-1 rounded-2xl bg-[#E6FFDA] px-4 py-3 text-center text-sm font-semibold text-[#103928]"
          >
            Ou crie sua conta grátis e mande até {accountPerDay} por dia
          </Link>
        ) : null}
        {quota.kind === "empty" ? (
          <p className="text-center text-xs text-[#111B21]/60">Amanhã você tem {quota.perDay} de novo.</p>
        ) : null}

        {downloadHref ? (
          <a
            href={downloadHref}
            download="figurinha-com-audio-whatsapp.mp4"
            onClick={() => track("mp4_baixado", { botao: "oferta_creditos", com_marca: !signedIn })}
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
 * Preço à vista, embaixo do botão do WhatsApp, para quem não tem plano nem crédito. Some enquanto a cota carrega e com
 * a chave desligada.
 */
export function CreditPriceLine({ lugar, className = "" }: { lugar: string; className?: string }) {
  const { quota, flagOn, config } = useCreateQuota()
  const show = flagOn && quota.kind !== "credit" && quota.kind !== "plan" && quota.kind !== "unknown"
  const props: Props = { ponto: "limite_envio", lugar, motivo: "preco_fixo", ...quotaProps(quota) }
  // Evento próprio: a linha aparece antes de qualquer envio, então não conta como limite atingido.
  useTrackOnce("preco_mostrado", show, props)
  if (!show) return null
  return (
    <p data-testid="credit-price-line" className={`text-center text-sm text-[#111B21]/65 ${className}`}>
      Quer mandar mais?{" "}
      <Link
        href={planHref("limite_envio")}
        onClick={() => track("oferta_clicada", { ...props, opcao: null })}
        className="font-semibold text-[#008069] underline-offset-4 hover:underline"
      >
        {PLAN_NAME} a partir de {formatBRL(cheapest(config.planos) / 100)}
      </Link>
    </p>
  )
}

/**
 * Linha no topo do editor: quantos envios sobram, que o próximo usa crédito, que confirmar o WhatsApp libera mais, ou,
 * com motivo para oferecer, a oferta do plano antes de a pessoa gastar tempo criando.
 */
export function CreateQuotaBar() {
  const { quota, reason, config } = useCreateQuota()
  const props: Props = { ponto: "limite_envio", lugar: "criar_topo", motivo: reason, ...quotaProps(quota) }
  useTrackOnce("oferta_mostrada", Boolean(reason), props)

  if (reason) {
    const confirmFirst = quota.kind === "confirm"
    const price = formatBRL(cheapest(config.planos) / 100)
    const primary =
      "inline-flex h-11 touch-manipulation items-center gap-1.5 rounded-full bg-[#25D366] px-4 text-sm font-bold text-[#103928] outline-none hover:bg-[#1ebe5d] focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
    const secondary = "text-sm font-semibold text-white underline-offset-4 hover:underline"
    return (
      <div data-testid="quota-offer" role="status" className="mt-4 rounded-[1.75rem] bg-[#103928] p-4 text-white sm:p-5">
        <p className="text-base font-bold">
          {reason === "sem_cota_conta" ? "Seus envios de hoje acabaram." : "Você já pediu o grátis de hoje."}
        </p>
        <p className="mt-1 text-sm leading-relaxed text-white/75">
          {reason === "segundo_pedido" ? "Se não chegou, aperte enviar no WhatsApp. " : null}
          {confirmFirst
            ? `Para mandar mais hoje, confirme seu WhatsApp: é grátis e libera até ${config.accountPerDay} por dia.`
            : `Dá para criar agora. Para mandar mais hoje, assine o ${PLAN_NAME}.`}
          {quota.kind === "empty" ? ` Amanhã você tem ${quota.perDay} de novo.` : null}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          {confirmFirst ? (
            <button
              type="button"
              data-testid="quota-offer-confirm"
              onClick={() => {
                track("convite_conta_clicado", { ...props })
                openConfirmPrompt()
              }}
              className={primary}
            >
              Confirmar WhatsApp
            </button>
          ) : null}
          <Link
            href={planHref("limite_envio")}
            data-testid="quota-offer-buy"
            onClick={() => track("oferta_clicada", { ...props, opcao: null })}
            className={confirmFirst ? secondary : primary}
          >
            {confirmFirst ? null : <AnimatedIcon icon={DollarSignIcon} size={16} />}
            {confirmFirst ? `${PLAN_NAME} a partir de ${price}` : `A partir de ${price}`}
          </Link>
          {quota.kind === "guest" ? (
            <Link
              href="/cadastro?volta=%2Fcriar"
              onClick={() => track("convite_conta_clicado", { ...props })}
              className={secondary}
            >
              Ou crie a conta e mande até {config.accountPerDay} por dia
            </Link>
          ) : null}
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
        {quota.perDay === 1 ? "envio grátis" : "envios grátis"}.
      </QuotaLine>
    )
  }
  if (quota.kind === "credit") {
    return (
      <QuotaLine testId="quota-credit">
        Esta vai usar <strong>1 crédito</strong>. Saldo: <strong className="tabular-nums">{quota.balance}</strong>.
      </QuotaLine>
    )
  }
  if (quota.kind === "confirm") {
    return (
      <QuotaLine testId="quota-confirm" tone="warn">
        {quota.unlock > 0
          ? `Confirme seu WhatsApp e tenha +${quota.unlock} envios grátis por dia.`
          : "Confirme seu WhatsApp para usar seus envios e créditos."}{" "}
        <button type="button" onClick={openConfirmPrompt} className="font-bold underline underline-offset-2">
          Confirmar agora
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
