"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react"
import { WhatsappEntrySheet } from "@/components/auth/whatsapp-entry"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { DollarSignIcon } from "@/components/icons/custom"
import { DownloadIcon } from "@/components/icons/download"
import { Button } from "@/components/ui/button"
import { ResponsiveSheet } from "@/components/ui/responsive-sheet"
import { useFlagOn } from "@/hooks/use-flag-on"
import { rememberSignupPlace, track } from "@/lib/analytics"
import { authClient } from "@/lib/auth-client"
import { tagBotRequest } from "@/lib/bot-ref"
import { CREDIT_PACKAGES, cheapestOfferLabel, type CreditPackage } from "@/lib/credit-packages"
import { readCreditStatus, subscribeCreditStatus } from "@/lib/credit-status"
import {
  CREATE_OFFER_FLAG,
  CREATE_OFFER_ORIGIN,
  PRICE_LINE_ORIGIN,
  WATERMARK_MODAL_ORIGIN,
  cheapestPackage,
  createQuota,
  markWatermarkModalSeen,
  offerReason,
  quotaProps,
  watermarkModalSeen,
  type CreateQuota,
  type OfferReason,
} from "@/lib/create-quota"
import { countRequest, requestsToday, subscribeRequests } from "@/lib/daily-requests"
import { formatBRL } from "@/lib/format"
import { savePendingSticker } from "@/lib/pending-sticker"
import { openConfirmPrompt } from "@/lib/phone-status"
import { readQuotaConfig } from "@/lib/quota-config"
import { withResumeSend } from "@/lib/resume-send"
import { soundStickerChatHref } from "@/lib/whatsapp-bot"
import { whatsappEntryEnabled } from "@/lib/whatsapp-entry"

type Props = Record<string, string | number | boolean | null>

/** Compra de um pacote já escolhido: a página de créditos abre o Pix na hora (components/credits/credit-store.tsx). */
function creditsHref(origem: string, pack?: CreditPackage) {
  const query = new URLSearchParams({ origem })
  if (pack) query.set("pacote", pack.id)
  return `/creditos?${query.toString()}`
}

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
  const userId = data?.user.id ?? null
  const quota = createQuota({ pending: isPending, userId }, status)
  const reason = flagOn ? offerReason(quota, requests, config.guestPerDay) : null
  return { quota, reason, flagOn, config, requests, signedIn: Boolean(data?.user), userId }
}

/** Manda o evento uma vez por montagem, quando `when` fica verdadeiro. */
function useTrackOnce(event: "oferta_creditos_mostrada" | "preco_mostrado", when: boolean, properties: Props) {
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

/**
 * Todo botão que abre o bot com uma figurinha passa por aqui. Na ordem:
 * - sem conta, depois das grátis de quem não tem conta (contadas neste aparelho): o pedido de cadastro, pelo WhatsApp
 *   ou pelo e-mail, com os envios a mais da conta e a oferta de tirar a marca d'água. Antes disso, segue direto;
 * - conta sem crédito e sem grátis (ou sem o WhatsApp confirmado): a folha de créditos, que sempre deixa abrir o
 *   WhatsApp mesmo assim;
 * - conta sem crédito, no primeiro envio neste aparelho: o modal da marca d'água, com "enviar com marca" e "tirar a
 *   marca com créditos". Ele não trava o envio.
 * Sem nada disso, o link segue, com o código do PostHog (lib/bot-ref.ts), e o pedido conta para hoje.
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
  returnTo: origin,
  onOpen,
}: {
  stickerId: string | null
  number: string | null
  lugar: string
  downloadHref?: string
  /** Segredo da figurinha publicada sem conta, para ela ir para a conta criada aqui. */
  claim?: string | null
  /** Para onde voltar depois de entrar, se o link abrir em outro navegador. Padrão: a figurinha no feed. */
  returnTo?: string
  onOpen?: () => void
}) {
  const { quota, reason, config, requests, userId } = useCreateQuota()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [entryOpen, setEntryOpen] = useState(false)
  const [watermarkOpen, setWatermarkOpen] = useState(false)
  const needsAccount = quota.kind === "guest" && Boolean(stickerId) && requests >= config.guestPerDay
  const props: Props = { ponto: "limite_envio", lugar, motivo: reason, ...quotaProps(quota), pedidos_hoje: requestsToday() }
  const botHref = stickerId ? soundStickerChatHref(stickerId, number) : null

  function proceed(link: HTMLAnchorElement) {
    if (stickerId) tagBotRequest(link, stickerId, number)
    countRequest()
    onOpen?.()
  }

  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (needsAccount) {
      event.preventDefault()
      setEntryOpen(true)
      track("cadastro_pedido_ao_enviar", { lugar, metodo: whatsappEntryEnabled() ? "whatsapp" : "email" })
      return
    }
    if (reason && stickerId) {
      event.preventDefault()
      setOpen(true)
      // Conta confirmada que já usou os grátis de hoje: o limite visto no site (o bot manda o dele quando bloqueia).
      if (reason === "sem_cota_conta") {
        track("limite_gratis_mostrado", {
          canal: "site", lugar, momento: "bloqueado", tem_conta: true, oferta: "creditos", envios_por_dia: quota.kind === "empty" ? quota.perDay : null,
        })
      }
      track("oferta_creditos_mostrada", props)
      return
    }
    if (quota.kind === "free" && stickerId && userId && !watermarkModalSeen(userId)) {
      event.preventDefault()
      markWatermarkModalSeen(userId)
      setWatermarkOpen(true)
      track("modal_marca_exibido", { lugar })
      return
    }
    proceed(event.currentTarget)
  }

  // Depois de o navegador seguir o link: fechar antes tiraria o link da página.
  function closeAfterLink(close: (open: boolean) => void) {
    window.setTimeout(() => close(false), 0)
  }

  let sheet: ReactNode = null
  const accountCopy = guestLimitCopy(config.guestPerDay, config.accountPerDay)
  if (stickerId && (needsAccount || entryOpen)) {
    // A folha só escolhe o jeito de entrar; o cadastro pelo WhatsApp segue em tela cheia e volta para onde a pessoa
    // tocou, com o envio continuando sozinho (lib/resume-send.ts).
    const returnTo = withResumeSend(origin ?? `/feed/${stickerId}`)
    sheet = whatsappEntryEnabled() ? (
      <WhatsappEntrySheet
        open={entryOpen}
        onOpenChange={setEntryOpen}
        title={accountCopy.title}
        description={accountCopy.description}
        returnTo={returnTo}
        stickerId={stickerId}
        claim={claim}
        place="envio"
        haveAccountHref={`/entrar?volta=${encodeURIComponent(returnTo)}`}
      />
    ) : (
      <AccountSheet open={entryOpen} onOpenChange={setEntryOpen} returnTo={returnTo} lugar={lugar} copy={accountCopy} />
    )
  } else if (reason && stickerId) {
    sheet = (
      <CreditOfferSheet
        open={open}
        onOpenChange={setOpen}
        reason={reason}
        quota={quota}
        accountPerDay={config.accountPerDay}
        props={props}
        stickerId={stickerId}
        botHref={botHref}
        downloadHref={downloadHref}
        onAnyway={(link) => {
          track("oferta_creditos_ignorada", props)
          proceed(link)
          closeAfterLink(setOpen)
        }}
      />
    )
  } else if (stickerId && (watermarkOpen || quota.kind === "free")) {
    sheet = (
      <WatermarkSheet
        open={watermarkOpen}
        onOpenChange={setWatermarkOpen}
        botHref={botHref}
        onSend={(link) => {
          track("modal_marca_enviou_com_marca", { lugar })
          proceed(link)
          closeAfterLink(setWatermarkOpen)
        }}
        onCredits={() => {
          track("modal_marca_creditos_clicado", { lugar })
          savePendingSticker(stickerId)
          setWatermarkOpen(false)
          router.push(creditsHref(WATERMARK_MODAL_ORIGIN, cheapestPackage()))
        }}
      />
    )
  }

  return { onClick, sheet, reason }
}

/** Título e texto do pedido de conta, quando quem não tem conta gastou as grátis de hoje. */
function guestLimitCopy(guestPerDay: number, accountPerDay: number) {
  const title =
    guestPerDay === 0 ? "Crie sua conta para enviar" : guestPerDay === 1 ? "Seu envio grátis de hoje já foi" : "Seus envios grátis de hoje acabaram"
  const sends = accountPerDay === 1 ? "1 figurinha" : `${accountPerDay} figurinhas`
  return {
    title,
    description: `${guestPerDay === 0 ? "É grátis: com conta, você recebe" : "Crie sua conta grátis e receba"} ${sends} por dia, com marca d'água. Para mandar sem marca: ${cheapestOfferLabel()}.`,
  }
}

/** Sem o cadastro pelo WhatsApp ligado: o pedido de conta leva ao cadastro por e-mail, que volta para a figurinha. */
function AccountSheet({
  open,
  onOpenChange,
  returnTo,
  lugar,
  copy,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  returnTo: string
  lugar: string
  copy: { title: string; description: string }
}) {
  const back = encodeURIComponent(returnTo)
  // Os mesmos eventos da folha do WhatsApp (components/auth/whatsapp-entry.tsx), com lugar "envio".
  useEffect(() => {
    if (!open) return
    track("cadastro_folha_aberta", { lugar: "envio", tela: lugar })
    rememberSignupPlace("envio")
  }, [open, lugar])
  function change(next: boolean) {
    if (!next && open) track("cadastro_folha_fechada", { lugar: "envio", tela: lugar })
    onOpenChange(next)
  }
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={change}
      title={copy.title}
      description={copy.description}
      wrap
      aboveWatch
    >
      <div className="grid gap-3" data-testid="account-needed-sheet">
        <Button asChild className="h-12 w-full text-base">
          <Link
            href={`/cadastro?volta=${back}`}
            onClick={() => {
              track("convite_conta_clicado", { lugar, ponto: "envio" })
              track("cadastro_metodo", { metodo: "email", lugar: "envio" })
            }}
          >
            Criar conta grátis
          </Link>
        </Button>
        <Button asChild variant="outline" className="h-12 w-full text-base">
          <Link href={`/entrar?volta=${back}`}>Já tenho conta</Link>
        </Button>
      </div>
    </ResponsiveSheet>
  )
}

/**
 * Primeiro envio de quem tem conta e não tem crédito: a figurinha vai com marca d'água, e dá para tirar com créditos.
 * As duas saídas são iguais em peso; nenhuma trava o envio.
 */
function WatermarkSheet({
  open,
  onOpenChange,
  botHref,
  onSend,
  onCredits,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  botHref: string | null
  onSend: (link: HTMLAnchorElement) => void
  onCredits: () => void
}) {
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Sua figurinha vai com marca d'água"
      description={`Quer mandar sem marca? ${cheapestOfferLabel()} no Pix.`}
      wrap
      aboveWatch
    >
      <div className="grid gap-2" data-testid="watermark-sheet">
        <button
          type="button"
          data-testid="watermark-credits"
          onClick={onCredits}
          className="flex min-h-14 touch-manipulation items-center justify-center gap-2 rounded-2xl bg-[#25D366] px-4 py-3 font-bold text-[#103928] transition-colors hover:bg-[#1ebe5d]"
        >
          <AnimatedIcon icon={DollarSignIcon} size={18} />
          Tirar a marca com créditos
        </button>
        {botHref ? (
          <a
            href={botHref}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="watermark-send"
            onClick={(event) => onSend(event.currentTarget)}
            className="flex min-h-14 touch-manipulation items-center justify-center rounded-2xl bg-white px-4 py-3 font-bold text-[#111B21] ring-1 ring-[#111B21]/12 transition-colors hover:ring-[#008069]/50"
          >
            Enviar com marca d&apos;água
          </a>
        ) : null}
      </div>
    </ResponsiveSheet>
  )
}

/** "Seu envio grátis de hoje já foi" / "Seus envios grátis de hoje acabaram". */
function outOfFreeText(perDay: number) {
  return perDay === 1 ? "Seu envio grátis de hoje já foi" : "Seus envios grátis de hoje acabaram"
}

function CreditOfferSheet({
  open,
  onOpenChange,
  reason,
  quota,
  accountPerDay,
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
  accountPerDay: number
  props: Props
  stickerId: string
  botHref: string | null
  downloadHref?: string
  onAnyway: (link: HTMLAnchorElement) => void
}) {
  const router = useRouter()
  // Sem o WhatsApp confirmado, o bot não reconhece a conta: confirmar vem antes de comprar.
  const confirmFirst = quota.kind === "confirm"
  const title =
    reason === "sem_cota_conta" ? outOfFreeText(quota.kind === "empty" ? quota.perDay : 1) : "Confirme seu WhatsApp para mandar mais"
  const description = confirmFirst
    ? `Confirmar é grátis e libera ${accountPerDay === 1 ? "1 envio" : `${accountPerDay} envios`} por dia, com marca d'água.`
    : "Com créditos você manda agora, sem marca d'água. 1 crédito = 1 figurinha."

  function buy(pack: CreditPackage) {
    track("oferta_creditos_clicada", { ...props, pacote: pack.id })
    savePendingSticker(stickerId)
    router.push(creditsHref(CREATE_OFFER_ORIGIN, pack))
  }

  return (
    <ResponsiveSheet open={open} onOpenChange={onOpenChange} title={title} description={description} wrap aboveWatch>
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
              Confirmar WhatsApp
            </button>
            <p className="mt-1 text-center text-xs text-[#111B21]/60">Ou compre créditos e mande sem marca:</p>
          </>
        ) : null}
        {CREDIT_PACKAGES.map((pack, index) => (
          <button
            key={pack.id}
            type="button"
            data-testid={`credit-offer-${pack.id}`}
            onClick={() => buy(pack)}
            className={`flex min-h-14 touch-manipulation items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition-colors ${
              index === 0 && !confirmFirst
                ? "bg-[#25D366] text-[#103928] hover:bg-[#1ebe5d]"
                : "bg-white text-[#111B21] ring-1 ring-[#111B21]/12 hover:ring-[#008069]/50"
            }`}
          >
            <span className="font-bold">{pack.credits} créditos</span>
            <span className="font-semibold tabular-nums">{formatBRL(pack.amountCents / 100)}</span>
          </button>
        ))}
        <p className="text-center text-xs leading-relaxed text-[#111B21]/60">Pague com Pix. Créditos não expiram.</p>
        {quota.kind === "empty" ? (
          <p className="text-center text-xs text-[#111B21]/60">Amanhã você tem {quota.perDay} grátis de novo.</p>
        ) : null}

        {downloadHref ? (
          <a
            href={downloadHref}
            download="figurinha-com-audio-whatsapp.mp4"
            onClick={() => track("mp4_baixado", { botao: "oferta_creditos", com_marca: true })}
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
 * Preço à vista, embaixo do botão do WhatsApp da galeria, para quem não tem crédito. Some enquanto a cota carrega e
 * com a chave desligada. Não aparece depois de publicar (saiu em 17/12: ninguém clicava).
 */
export function CreditPriceLine({ lugar, className = "" }: { lugar: string; className?: string }) {
  const { quota, flagOn } = useCreateQuota()
  const show = flagOn && quota.kind !== "credit" && quota.kind !== "unknown"
  const props: Props = { ponto: "limite_envio", lugar, motivo: "preco_fixo", ...quotaProps(quota) }
  // Evento próprio: a linha aparece antes de qualquer envio, então não conta como limite atingido.
  useTrackOnce("preco_mostrado", show, props)
  if (!show) return null
  return (
    <p data-testid="credit-price-line" className={`text-center text-sm text-[#111B21]/65 ${className}`}>
      Quer sem marca d&apos;água?{" "}
      <Link
        href={creditsHref(PRICE_LINE_ORIGIN)}
        onClick={() => track("oferta_creditos_clicada", { ...props, pacote: null })}
        className="font-semibold text-[#008069] underline-offset-4 hover:underline"
      >
        {cheapestOfferLabel()}
      </Link>
    </p>
  )
}

/**
 * Linha no topo do editor: quantos envios sobram, que o próximo usa crédito, que confirmar o WhatsApp libera envio,
 * ou, com motivo para oferecer, a oferta de créditos antes de a pessoa gastar tempo criando. Criar é livre para todos.
 */
export function CreateQuotaBar() {
  const { quota, reason, config } = useCreateQuota()
  // Sem conta, criar é livre e o cadastro só é pedido no envio: a barra não fala de oferta antes da hora.
  const offer = reason && quota.kind !== "guest" ? reason : null
  const props: Props = { ponto: "limite_envio", lugar: "criar_topo", motivo: offer, ...quotaProps(quota) }
  useTrackOnce("oferta_creditos_mostrada", Boolean(offer), props)

  if (offer) {
    const confirmFirst = quota.kind === "confirm"
    const primary =
      "inline-flex h-11 touch-manipulation items-center gap-1.5 rounded-full bg-[#25D366] px-4 text-sm font-bold text-[#103928] outline-none hover:bg-[#1ebe5d] focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
    const secondary = "text-sm font-semibold text-white underline-offset-4 hover:underline"
    const pack = cheapestPackage()
    return (
      <div data-testid="quota-offer" role="status" className="mt-4 rounded-[1.75rem] bg-[#103928] p-4 text-white sm:p-5">
        <p className="text-base font-bold">
          {confirmFirst ? "Confirme seu WhatsApp para mandar mais." : `${outOfFreeText(quota.kind === "empty" ? quota.perDay : 1)}.`}
        </p>
        <p className="mt-1 text-sm leading-relaxed text-white/75">
          {confirmFirst
            ? `Dá para criar agora. Confirmar é grátis e libera ${config.accountPerDay} por dia, com marca d'água.`
            : "Dá para criar agora. Com créditos, você manda hoje mesmo e sem marca d'água."}
          {quota.kind === "empty" ? ` Amanhã você tem ${quota.perDay} grátis de novo.` : null}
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
            href={creditsHref(CREATE_OFFER_ORIGIN, confirmFirst ? undefined : pack)}
            data-testid="quota-offer-buy"
            onClick={() => track("oferta_creditos_clicada", { ...props, pacote: confirmFirst ? null : pack.id })}
            className={confirmFirst ? secondary : primary}
          >
            {confirmFirst ? null : <AnimatedIcon icon={DollarSignIcon} size={16} />}
            {cheapestOfferLabel()}
          </Link>
        </div>
      </div>
    )
  }

  if (quota.kind === "guest" && config.guestPerDay > 0) {
    return (
      <QuotaLine testId="quota-guest">
        Sem conta, {config.guestPerDay === 1 ? "1 envio grátis" : `${config.guestPerDay} envios grátis`} por dia no
        WhatsApp, com marca d&apos;água. Com conta, <strong className="tabular-nums">{config.accountPerDay}</strong>.
      </QuotaLine>
    )
  }
  if (quota.kind === "free") {
    return (
      <QuotaLine testId="quota-free">
        Hoje você ainda tem{" "}
        <strong className="tabular-nums">
          {quota.left} de {quota.perDay}
        </strong>{" "}
        {quota.perDay === 1 ? "envio grátis" : "envios grátis"}, com marca d&apos;água.
      </QuotaLine>
    )
  }
  if (quota.kind === "credit") {
    return (
      <QuotaLine testId="quota-credit">
        Esta vai usar <strong>1 crédito</strong> e sai sem marca d&apos;água. Saldo:{" "}
        <strong className="tabular-nums">{quota.balance}</strong>.
      </QuotaLine>
    )
  }
  if (quota.kind === "confirm") {
    return (
      <QuotaLine testId="quota-confirm" tone="warn">
        Confirme seu WhatsApp para ter {config.accountPerDay} envios grátis por dia e usar seus créditos.{" "}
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
