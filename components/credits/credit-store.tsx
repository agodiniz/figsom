"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { notifyCreditsChanged } from "@/components/credits/credit-badge"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { CheckIcon } from "@/components/icons/check"
import { ChevronRightIcon } from "@/components/icons/chevron-right"
import { CircleCheckIcon } from "@/components/icons/circle-check"
import { CalendarXIcon, InfinityIcon, StickerIcon, ZapIcon } from "@/components/icons/custom"
import { RotateCCWIcon } from "@/components/icons/rotate-ccw"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { CREDIT_PACKAGES, discountPercent, findCreditPackage, pricePerCredit, type CreditPackage } from "@/lib/credit-packages"
import { useBotDown, useBotNumber } from "@/hooks/use-bot-down"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { tagBotRequest } from "@/lib/bot-ref"
import { clearPendingSticker, readPendingSticker } from "@/lib/pending-sticker"
import { useNeedsPhoneConfirm } from "@/hooks/use-phone-status"
import { openConfirmPrompt } from "@/lib/phone-status"
import { soundStickerChatHref } from "@/lib/whatsapp-bot"
import { track } from "@/lib/analytics"
import { readOrigem } from "@/lib/bot-attribution"
import { authClient } from "@/lib/auth-client"
import { formatBRL } from "@/lib/format"
import {
  clearPendingPix,
  isPixOver,
  readPendingPix,
  savePendingPix,
  takeRecharge,
  type PendingPix,
} from "@/lib/pending-pix"
import { cn } from "@/lib/utils"

type OrderStatus = "PENDING" | "PAID" | "EXPIRED" | "REFUNDED" | "FAILED"

type Checkout =
  | { phase: "creating" }
  | { phase: "error"; message: string }
  | { phase: "waiting"; orderId: string; brCode: string; qrCode: string; expiresAt: string }
  | { phase: "paid"; balance: number | null }
  | { phase: "expired" }

const POLL_MS = 4000

/**
 * Opções de créditos. Tocar numa opção abre o Pix, que espera o pagamento e confirma sozinho.
 * Fechar o Pix sem pagar cancela o pedido aqui (o provedor não cancela o Pix sozinho). Sair da página ou do app não
 * cancela: o Pix fica guardado no aparelho e reabre com o mesmo QR Code.
 * Sem conta (`signedIn` false), os preços aparecem do mesmo jeito; tocar num pacote leva ao cadastro e volta com ele
 * escolhido (`?pacote=`).
 */
export function CreditStore({ signedIn }: { signedIn: boolean }) {
  const router = useRouter()
  const [selected, setSelected] = useState<CreditPackage | null>(null)
  const [resume, setResume] = useState<PendingPix | null>(null)
  const pendingOrder = useRef<string | null>(null)
  const botDown = useBotDown()
  const { data: session } = authClient.useSession()
  const userId = session?.user.id ?? null

  const visitTracked = useRef(false)
  // De qual oferta a pessoa veio (criador, modal, marca d'água, aviso de limite): vai no pacote_escolhido e no Pix.
  const [offerOrigin, setOfferOrigin] = useState("site")

  // Uma vez por visita: de onde veio (bot, menu, home…) e quem voltou do cadastro com um pacote escolhido.
  // UTM e origem ficam na URL: o $pageview do PostHog pode sair depois deste efeito.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (!visitTracked.current) {
      visitTracked.current = true
      const fromBot = params.get("de") === "bot" || params.get("utm_medium") === "bot"
      const origem = readOrigem(params.get("origem")) ?? (fromBot ? "bot" : "site")
      queueMicrotask(() => setOfferOrigin(origem))
      const pacote = findCreditPackage(params.get("pacote"))?.id ?? null
      track("creditos_visitado", { origem, logado: signedIn, pacote })
      if (fromBot) track("link_creditos_do_bot_aberto", { origem, logado: signedIn })
    }
    const chosen = signedIn ? findCreditPackage(params.get("pacote")) : null
    if (chosen) queueMicrotask(() => setSelected((current) => current ?? chosen))
    if (params.has("de") || params.has("pacote")) {
      params.delete("de")
      params.delete("pacote")
      const query = params.toString()
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${query ? `?${query}` : ""}`)
    }
  }, [signedIn])

  function choose(option: CreditPackage) {
    track("pacote_escolhido", {
      pacote: option.id,
      valor: option.amountCents / 100,
      logado: signedIn,
      origem_oferta: offerOrigin,
    })
    if (!signedIn) {
      const back = `/creditos?pacote=${option.id}&origem=${encodeURIComponent(offerOrigin)}`
      router.push(`/cadastro?volta=${encodeURIComponent(back)}`)
      return
    }
    setSelected(option)
  }

  useEffect(() => {
    if (!userId) return
    const pending = readPendingPix(userId)
    const pendingPack = pending ? findCreditPackage(pending.packageId) : null
    const recharge = findCreditPackage(takeRecharge())
    queueMicrotask(() => {
      if (pending && pendingPack) {
        setResume(pending)
        setSelected((current) => current ?? pendingPack)
      } else if (recharge) {
        setSelected((current) => current ?? recharge)
      }
    })
  }, [userId])

  function close() {
    setSelected(null)
    setResume(null)
    const orderId = pendingOrder.current
    pendingOrder.current = null
    if (orderId) {
      clearPendingPix(orderId)
      void cancel(orderId)
    }
  }

  async function cancel(orderId: string) {
    try {
      const response = await fetch(`/api/creditos/pix?pedido=${orderId}`, { method: "DELETE", keepalive: true })
      const data = (await response.json().catch(() => null)) as { order?: { status: OrderStatus; credits: number } } | null
      if (data?.order?.status === "PAID") {
        toast.success(`Pagamento confirmado: ${data.order.credits} créditos na sua carteira.`)
        notifyCreditsChanged()
        router.refresh()
      } else if (response.ok) {
        toast("Pix cancelado. Nada foi cobrado.")
      }
    } catch {
      // Sem rede: o Pix vence sozinho em 30 minutos.
    }
  }

  return (
    <>
      {botDown ? (
        <p data-testid="bot-down-store" className="rounded-2xl bg-[#FFF3D6] p-4 text-sm leading-relaxed text-[#5c3d00]">
          Nosso número do WhatsApp está fora do ar e ainda não temos previsão de volta. Você pode comprar, mas os créditos só poderão ser usados
          quando ele voltar. Eles não expiram.
        </p>
      ) : null}
      <ul className="grid gap-3" aria-label="Opções de créditos">
        {CREDIT_PACKAGES.map((option) => (
          <li key={option.id} className={cn(option.featured && "pt-3")}>
            <CreditOption option={option} onSelect={() => choose(option)} />
          </li>
        ))}
      </ul>
      <Dialog open={selected !== null} onOpenChange={(open) => !open && close()}>
        <DialogContent>
          {selected ? (
            <PixCheckout
              key={selected.id}
              option={selected}
              origin={offerOrigin}
              userId={userId}
              resume={resume?.packageId === selected.id ? resume : null}
              onPending={(orderId) => {
                pendingOrder.current = orderId
              }}
              onDone={close}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  )
}

function CreditOption({ option, onSelect }: { option: CreditPackage; onSelect: () => void }) {
  const discount = discountPercent(option)
  const price = formatBRL(option.amountCents / 100)
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-label={`${option.credits} créditos por ${price}`}
      className={cn(
        "group relative flex w-full items-center gap-3 rounded-[1.5rem] bg-white p-4 text-left outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-[#25D366] sm:gap-4 sm:p-5",
        option.featured
          ? "shadow-[0_14px_40px_-24px_rgba(0,128,105,0.9)] ring-2 ring-[#25D366]"
          : "shadow-[0_10px_30px_-22px_rgba(17,27,33,0.6)] ring-1 ring-[#111B21]/8",
      )}
    >
      {option.featured ? (
        <span className="absolute -top-3 left-5 rounded-full bg-[#25D366] px-3 py-1 text-xs font-bold tracking-wide text-[#103928] uppercase">
          Mais escolhido
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-bold">{option.credits} créditos</span>
        <span className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-[#111B21]/65">
          {formatBRL(pricePerCredit(option))} por figurinha
          {discount > 0 ? (
            <span className="rounded-full bg-[#E6FFDA] px-2 py-0.5 text-xs font-bold text-[#008069]">
              economize {discount}%
            </span>
          ) : null}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block text-xl font-bold text-[#103928] sm:text-2xl">{price}</span>
        <span className="text-xs font-semibold text-[#111B21]/55">no Pix</span>
      </span>
      <span className="-mr-1 shrink-0 text-[#111B21]/35 transition-colors group-hover:text-[#008069]" aria-hidden="true">
        <AnimatedIcon icon={ChevronRightIcon} size={20} />
      </span>
    </button>
  )
}

function PixCheckout({
  option,
  origin,
  userId,
  resume,
  onPending,
  onDone,
}: {
  option: CreditPackage
  /** Oferta que trouxe a pessoa, para o pix_gerado (origem_oferta). */
  origin: string
  userId: string | null
  /** Pix deste pacote que ficou esperando: reabre o mesmo QR Code em vez de gerar outro. */
  resume: PendingPix | null
  onPending: (orderId: string | null) => void
  onDone: () => void
}) {
  const router = useRouter()
  const [checkout, setCheckout] = useState<Checkout>(() =>
    resume
      ? {
          phase: "waiting",
          orderId: resume.orderId,
          brCode: resume.brCode,
          qrCode: resume.qrCode,
          expiresAt: resume.expiresAt,
        }
      : { phase: "creating" },
  )
  const [copied, setCopied] = useState(false)
  const started = useRef(resume !== null)
  const open = useRef(true)

  useEffect(() => {
    open.current = true
    return () => {
      open.current = false
    }
  }, [])

  const create = useCallback(async () => {
    setCheckout({ phase: "creating" })
    setCopied(false)
    try {
      const response = await fetch("/api/creditos/pix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pacote: option.id, origem: origin }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || !data.pix) {
        setCheckout({ phase: "error", message: data.error ?? "Não deu para gerar o Pix agora." })
        return
      }
      // Janela fechada enquanto o Pix era gerado: não volta depois sozinho.
      if (userId && open.current) {
        savePendingPix({
          userId,
          orderId: data.order.id,
          packageId: option.id,
          credits: option.credits,
          brCode: data.pix.brCode,
          qrCode: data.pix.qrCode,
          expiresAt: data.pix.expiresAt,
        })
      }
      setCheckout({
        phase: "waiting",
        orderId: data.order.id,
        brCode: data.pix.brCode,
        qrCode: data.pix.qrCode,
        expiresAt: data.pix.expiresAt,
      })
    } catch {
      setCheckout({ phase: "error", message: "Sem conexão. Confere a internet e tenta de novo." })
    }
  }, [option.id, option.credits, origin, userId])

  useEffect(() => {
    if (started.current) return
    started.current = true
    void create()
  }, [create])

  const orderId = checkout.phase === "waiting" ? checkout.orderId : null
  const expiresAt = checkout.phase === "waiting" ? checkout.expiresAt : null

  // Só o Pix à espera de pagamento é cancelado ao fechar; pago, vencido ou com erro não tem o que cancelar.
  // Chaves para não devolver nada: o React 19 chama como limpeza qualquer retorno que não seja undefined.
  useEffect(() => {
    onPending(orderId)
  }, [orderId, onPending])

  useEffect(() => {
    if (!orderId || !expiresAt) return
    const waitingOrder = orderId
    const limit = expiresAt
    let stopped = false
    let busy = false
    async function poll() {
      if (stopped || busy) return
      busy = true
      try {
        const response = await fetch(`/api/creditos/pix?pedido=${orderId}`, { cache: "no-store" })
        if (!response.ok) return
        const data = (await response.json()) as { order: { status: OrderStatus }; balance: number }
        if (stopped) return
        if (data.order.status === "PAID") {
          clearPendingPix(waitingOrder)
          setCheckout({ phase: "paid", balance: data.balance })
          notifyCreditsChanged()
          router.refresh()
        } else if (data.order.status !== "PENDING" || isPixOver(limit)) {
          clearPendingPix(waitingOrder)
          setCheckout({ phase: "expired" })
        }
      } catch {
        // Sem rede: tenta de novo na próxima volta.
      } finally {
        busy = false
      }
    }
    void poll()
    const timer = window.setInterval(poll, POLL_MS)
    // Quem paga no celular sai para o app do banco. Ao voltar, confere na hora.
    const onVisible = () => document.visibilityState === "visible" && void poll()
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      stopped = true
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [orderId, expiresAt, router])

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      toast.success("Código Pix copiado.")
    } catch {
      toast.error("Não deu para copiar. Seleciona o código e copia na mão.")
    }
  }

  const price = formatBRL(option.amountCents / 100)

  if (checkout.phase === "paid") {
    return (
      <div className="grid justify-items-center gap-3 py-2 text-center" aria-live="polite">
        <span className="grid size-16 place-items-center rounded-full bg-[#25D366] text-[#103928]">
          <AnimatedIcon icon={CircleCheckIcon} size={32} autoplay />
        </span>
        <DialogTitle className="text-xl font-bold">Pagamento confirmado!</DialogTitle>
        <DialogDescription>
          {option.credits} créditos entraram na sua carteira.
          {checkout.balance !== null ? ` Saldo agora: ${checkout.balance} créditos.` : null}
        </DialogDescription>
        <PendingStickerAction onDone={onDone} />
      </div>
    )
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-center text-xl font-bold">
          {option.credits} créditos por {price}
        </DialogTitle>
        <DialogDescription className="text-center">
          Pague com Pix. Os créditos entram assim que o banco confirmar.
        </DialogDescription>
      </DialogHeader>

      {checkout.phase === "creating" ? (
        <div className="grid justify-items-center gap-3 py-4" aria-live="polite">
          <div className="size-52 animate-pulse rounded-2xl bg-black/5" />
          <p className="text-sm text-muted-foreground">Gerando o Pix…</p>
        </div>
      ) : null}

      {checkout.phase === "error" || checkout.phase === "expired" ? (
        <div className="grid gap-3" role="alert">
          <p className="rounded-2xl bg-[#FCF5EB] p-4 text-sm leading-relaxed">
            {checkout.phase === "expired"
              ? "Esse Pix expirou e não foi pago. Gere outro para continuar."
              : checkout.message}
          </p>
          <Button type="button" className="h-11" onClick={() => void create()}>
            <AnimatedIcon icon={RotateCCWIcon} size={16} />
            Gerar outro Pix
          </Button>
        </div>
      ) : null}

      {checkout.phase === "waiting" ? (
        <div className="grid gap-3">
          <div className="mx-auto w-52 rounded-2xl bg-white p-3 ring-1 ring-black/10">
            {/* O QR vem como data URL do provedor do Pix, não é imagem remota. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={checkout.qrCode} alt={`QR Code Pix de ${price}`} className="h-auto w-full" />
          </div>
          <label className="grid gap-1.5 text-sm font-medium">
            Pix copia e cola
            <textarea
              readOnly
              value={checkout.brCode}
              rows={3}
              className="w-full resize-none rounded-xl border border-input bg-white px-3 py-2 font-mono text-xs leading-relaxed"
              onFocus={(event) => event.currentTarget.select()}
            />
          </label>
          <Button type="button" className="h-11" onClick={() => void copy(checkout.brCode)}>
            {copied ? <AnimatedIcon icon={CheckIcon} size={16} autoplay /> : null}
            {copied ? "Copiado" : "Copiar código"}
          </Button>
          <p
            className="flex items-center justify-center gap-2 text-center text-sm font-medium text-[#008069]"
            aria-live="polite"
          >
            <span className="relative flex size-2.5" aria-hidden="true">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#25D366] opacity-75 motion-reduce:animate-none" />
              <span className="relative inline-flex size-2.5 rounded-full bg-[#25D366]" />
            </span>
            Esperando o pagamento
          </p>
          <p className="text-center text-xs leading-relaxed text-muted-foreground">
            Abra o app do banco, escolha Pix copia e cola e cole o código. Vale até {formatTime(checkout.expiresAt)}.
            Pode ir ao banco e voltar: este QR Code fica guardado aqui. Fechar esta janela cancela o Pix.
          </p>
        </div>
      ) : null}
    </>
  )
}

/**
 * Depois do Pix pago: quem veio do editor sem grátis nem saldo (lib/pending-sticker.ts) recebe a figurinha que estava
 * esperando com um toque. Sem figurinha guardada, só o lembrete de pedir pelo bot.
 */
function PendingStickerAction({ onDone }: { onDone: () => void }) {
  const botDown = useBotDown()
  const botNumber = useBotNumber()
  const [stickerId] = useState(readPendingSticker)
  const needsConfirm = useNeedsPhoneConfirm()
  const href = stickerId && !botDown ? soundStickerChatHref(stickerId, botNumber) : null
  if (needsConfirm) {
    // Conta nova (veio da oferta sem conta): o bot só usa os créditos de um WhatsApp confirmado na conta.
    return (
      <>
        <p className="text-sm text-[#111B21]/65">
          Falta um passo: ative seu WhatsApp na conta para os créditos valerem no nosso número.
        </p>
        <Button type="button" data-testid="paid-confirm-whatsapp" className="mt-1 h-12 w-full" onClick={openConfirmPrompt}>
          Ativar meu WhatsApp
        </Button>
        <Button type="button" variant="ghost" className="h-11 w-full" onClick={onDone}>
          Depois
        </Button>
      </>
    )
  }
  if (!stickerId || !href) {
    return (
      <>
        <p className="text-sm text-[#111B21]/65">Peça pelo bot no WhatsApp: cada figurinha com som usa 1 crédito.</p>
        <Button type="button" className="mt-1 h-11 w-full" onClick={onDone}>
          Pronto
        </Button>
      </>
    )
  }
  return (
    <>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        data-testid="receive-pending-sticker"
        onClick={(event) => {
          tagBotRequest(event.currentTarget, stickerId, botNumber)
          track("bot_pedido_aberto", { lugar: "compra", com_selo: false })
          // Fechar aqui tiraria o link da página antes de o navegador abri-lo: o Pronto fica embaixo.
          clearPendingSticker()
        }}
        className="mt-1 inline-flex h-12 w-full touch-manipulation items-center justify-center gap-2.5 rounded-full bg-[#25D366] px-5 text-base font-semibold text-[#111B21] transition-colors hover:bg-[#1ebe5d]"
      >
        <WhatsappIcon className="size-6" />
        Receber a figurinha no WhatsApp
      </a>
      <p className="text-sm text-[#111B21]/65">A figurinha que você criou chega com som e sem marca d&apos;água, usando 1 crédito.</p>
      <Button type="button" variant="ghost" className="h-11 w-full" onClick={onDone}>
        Pronto
      </Button>
    </>
  )
}

function formatTime(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "30 minutos"
  return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
}

const PERKS = [
  { icon: StickerIcon, title: "Sem marca d'água", text: "Toda figurinha sai limpa enquanto tiver crédito." },
  { icon: ZapIcon, title: "Pix cai na hora", text: "Os créditos entram em segundos." },
  { icon: CalendarXIcon, title: "Sem assinatura", text: "Paga uma vez, sem cobrança todo mês." },
  { icon: InfinityIcon, title: "Nunca expiram", text: "Use quando quiser." },
]

/** Os avisos de baixo, iguais em toda compra. */
export function CreditPerks({ tone = "light" }: { tone?: "light" | "dark" }) {
  const dark = tone === "dark"
  return (
    <ul className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
      {PERKS.map((perk) => (
        <li
          key={perk.title}
          className={cn(
            "grid content-start justify-items-center gap-1.5 rounded-2xl p-3",
            dark ? "bg-white/8 ring-1 ring-white/10" : "bg-white/60 ring-1 ring-[#111B21]/6",
          )}
        >
          <span
            className={cn(
              "grid size-9 place-items-center rounded-full",
              dark ? "bg-[#25D366] text-[#103928]" : "bg-[#E6FFDA] text-[#008069]",
            )}
            aria-hidden="true"
          >
            <AnimatedIcon icon={perk.icon} size={18} />
          </span>
          <span className="text-sm leading-tight font-semibold">{perk.title}</span>
          <span className={cn("hidden text-xs sm:block", dark ? "text-white/65" : "text-[#111B21]/60")}>{perk.text}</span>
        </li>
      ))}
    </ul>
  )
}

/** Como o crédito é gasto: vale para a carteira e para a compra. Igual à regra do bot (bot/src/credits.ts). */
export function CreditRule({ tone = "light" }: { tone?: "light" | "dark" }) {
  return (
    <p
      className={cn(
        "rounded-2xl p-4 text-sm leading-relaxed",
        tone === "dark" ? "bg-white/8 text-white/80" : "bg-[#E6FFDA] text-[#103928]",
      )}
    >
      Enquanto você tem créditos, cada figurinha usa 1 crédito e sai <strong className="font-semibold">sem marca d&apos;água</strong>.
      Os envios grátis do dia voltam, com marca, quando o saldo acaba.
    </p>
  )
}
