"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { notifyCreditsChanged } from "@/components/credits/credit-badge"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { CheckIcon } from "@/components/icons/check"
import { ChevronRightIcon } from "@/components/icons/chevron-right"
import { CircleCheckIcon } from "@/components/icons/circle-check"
import { RotateCCWIcon } from "@/components/icons/rotate-ccw"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useBotDown, useBotNumber } from "@/hooks/use-bot-down"
import { track } from "@/lib/analytics"
import type { Plan, PlanOption } from "@/lib/app-config"
import { authClient } from "@/lib/auth-client"
import { tagBotRequest } from "@/lib/bot-ref"
import { formatBRL } from "@/lib/format"
import { clearPendingPix, isPixOver, readPendingPix, savePendingPix, type PendingPix } from "@/lib/pending-pix"
import { clearPendingSticker, readPendingSticker } from "@/lib/pending-sticker"
import { openConfirmPrompt } from "@/lib/phone-status"
import { findOfferPoint, monthlyCents, PLAN_LABEL, PLAN_NAME, PLAN_OPTIONS, type OfferPoint } from "@/lib/plan-options"
import { cn } from "@/lib/utils"
import { soundStickerChatHref } from "@/lib/whatsapp-bot"

type OrderStatus = "PENDING" | "PAID" | "EXPIRED" | "REFUNDED" | "FAILED"

type Checkout =
  | { phase: "creating" }
  | { phase: "confirm" }
  | { phase: "error"; message: string }
  | { phase: "waiting"; orderId: string; brCode: string; qrCode: string; expiresAt: string }
  | { phase: "paid"; until: string | null }
  | { phase: "expired" }

const POLL_MS = 4000

/**
 * A oferta do Plano Ilimitado, a mesma em todo lugar: quem chega diz de onde veio (`?ponto=`). Tocar numa opção abre o
 * Pix, que espera o pagamento e confirma sozinho. Fechar sem pagar cancela o pedido aqui; sair da página ou do app não
 * cancela, o Pix fica guardado no aparelho. Sem conta, tocar numa opção leva ao cadastro e volta com ela escolhida.
 */
export function PlanStore({
  signedIn,
  active,
  plans,
}: {
  signedIn: boolean
  /** Já tem plano valendo: comprar soma o período ao fim dele. */
  active: boolean
  plans: Record<PlanOption, Plan>
}) {
  const router = useRouter()
  const [selected, setSelected] = useState<PlanOption | null>(null)
  const [point, setPoint] = useState<OfferPoint>("perfil")
  const [resume, setResume] = useState<PendingPix | null>(null)
  const pendingOrder = useRef<string | null>(null)
  const botDown = useBotDown()
  const { data: session } = authClient.useSession()
  const userId = session?.user.id ?? null
  const visitTracked = useRef(false)

  // Uma vez por visita: de onde veio e quem voltou do cadastro com uma opção escolhida. O UTM fica na URL, para o
  // $pageview do PostHog.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const origin = findOfferPoint(params.get("ponto"))
    if (!visitTracked.current) {
      visitTracked.current = true
      track("oferta_mostrada", { ponto: origin, tem_conta: signedIn })
      if (params.get("de") === "bot") track("link_creditos_do_bot_aberto", { origem: params.get("origem"), logado: signedIn })
    }
    const chosen = PLAN_OPTIONS.find((option) => option === params.get("opcao")) ?? null
    queueMicrotask(() => {
      setPoint(origin)
      if (signedIn && chosen) setSelected((current) => current ?? chosen)
    })
    if (params.has("de") || params.has("opcao")) {
      params.delete("de")
      params.delete("opcao")
      const query = params.toString()
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${query ? `?${query}` : ""}`)
    }
  }, [signedIn])

  useEffect(() => {
    if (!userId) return
    const pending = readPendingPix(userId)
    if (!pending) return
    queueMicrotask(() => {
      setResume(pending)
      setSelected((current) => current ?? pending.option)
    })
  }, [userId])

  function choose(option: PlanOption) {
    track("oferta_clicada", { ponto: point, opcao: option, tem_conta: signedIn })
    if (!signedIn) {
      router.push(`/cadastro?volta=${encodeURIComponent(`/plano?ponto=${point}&opcao=${option}`)}`)
      return
    }
    setSelected(option)
  }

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
      const response = await fetch(`/api/plano/pix?pedido=${orderId}`, { method: "DELETE", keepalive: true })
      const data = (await response.json().catch(() => null)) as { order?: { status: OrderStatus } } | null
      if (data?.order?.status === "PAID") {
        toast.success(`Pagamento confirmado: ${PLAN_NAME} ativo.`)
        notifyCreditsChanged()
        router.refresh()
      } else if (response.ok) {
        toast("Pix cancelado. Nada foi cobrado.")
      }
    } catch {
      // Sem rede: o Pix vence sozinho em 30 minutos.
    }
  }

  const monthly = monthlyCents(plans.mensal)

  return (
    <>
      {botDown ? (
        <p data-testid="bot-down-store" className="rounded-2xl bg-[#FFF3D6] p-4 text-sm leading-relaxed text-[#5c3d00]">
          Nosso número do WhatsApp está fora do ar e ainda não temos previsão de volta. O prazo do plano corre mesmo assim.
        </p>
      ) : null}
      <ul className="grid gap-3" aria-label="Opções do plano">
        {PLAN_OPTIONS.map((option) => {
          const plan = plans[option]
          const price = formatBRL(plan.valor / 100)
          const perMonth = monthlyCents(plan)
          const saving = monthly > 0 ? Math.round((1 - perMonth / monthly) * 100) : 0
          const featured = option === "anual"
          return (
            <li key={option} className={cn(featured && "pt-3")}>
              <button
                type="button"
                data-testid={`plan-${option}`}
                onClick={() => choose(option)}
                aria-label={`${active ? "Renovar" : "Assinar"} ${PLAN_LABEL[option].toLowerCase()} por ${price}`}
                className={cn(
                  "group relative flex w-full items-center gap-3 rounded-[1.5rem] bg-white p-4 text-left outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-[#25D366] sm:gap-4 sm:p-5",
                  featured
                    ? "shadow-[0_14px_40px_-24px_rgba(0,128,105,0.9)] ring-2 ring-[#25D366]"
                    : "shadow-[0_10px_30px_-22px_rgba(17,27,33,0.6)] ring-1 ring-[#111B21]/8",
                )}
              >
                {featured ? (
                  <span className="absolute -top-3 left-5 rounded-full bg-[#25D366] px-3 py-1 text-xs font-bold tracking-wide text-[#103928] uppercase">
                    Mais barato por mês
                  </span>
                ) : null}
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-bold">{PLAN_LABEL[option]}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-[#111B21]/65">
                    {plan.dias} dias
                    {saving > 0 ? (
                      <span className="rounded-full bg-[#E6FFDA] px-2 py-0.5 text-xs font-bold text-[#008069]">
                        {formatBRL(perMonth / 100)} por mês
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
            </li>
          )
        })}
      </ul>
      <Dialog open={selected !== null} onOpenChange={(open) => !open && close()}>
        <DialogContent>
          {selected ? (
            <PixCheckout
              key={selected}
              option={selected}
              plan={plans[selected]}
              point={point}
              userId={userId}
              resume={resume?.option === selected ? resume : null}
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

function PixCheckout({
  option,
  plan,
  point,
  userId,
  resume,
  onPending,
  onDone,
}: {
  option: PlanOption
  plan: Plan
  point: OfferPoint
  userId: string | null
  /** Pix desta opção que ficou esperando: reabre o mesmo QR Code em vez de gerar outro. */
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
      const response = await fetch("/api/plano/pix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ opcao: option, ponto: point }),
      })
      const data = await response.json().catch(() => ({}))
      if (data.confirmar) {
        setCheckout({ phase: "confirm" })
        return
      }
      if (!response.ok || !data.pix) {
        setCheckout({ phase: "error", message: data.error ?? "Não deu para gerar o Pix agora." })
        return
      }
      // Janela fechada enquanto o Pix era gerado: não volta depois sozinho.
      if (userId && open.current) {
        savePendingPix({
          userId,
          orderId: data.order.id,
          option,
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
  }, [option, point, userId])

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
        const response = await fetch(`/api/plano/pix?pedido=${orderId}`, { cache: "no-store" })
        if (!response.ok) return
        const data = (await response.json()) as { order: { status: OrderStatus }; plan: { until: string | null } }
        if (stopped) return
        if (data.order.status === "PAID") {
          clearPendingPix(waitingOrder)
          setCheckout({ phase: "paid", until: data.plan.until })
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

  const price = formatBRL(plan.valor / 100)
  const name = `${PLAN_NAME} ${PLAN_LABEL[option].toLowerCase()}`

  if (checkout.phase === "paid") {
    return (
      <div className="grid justify-items-center gap-3 py-2 text-center" aria-live="polite">
        <span className="grid size-16 place-items-center rounded-full bg-[#25D366] text-[#103928]">
          <AnimatedIcon icon={CircleCheckIcon} size={32} autoplay />
        </span>
        <DialogTitle className="text-xl font-bold">Pagamento confirmado!</DialogTitle>
        <DialogDescription>
          {PLAN_NAME} ativo{checkout.until ? ` até ${formatDay(checkout.until)}` : ""}.
        </DialogDescription>
        <PendingStickerAction onDone={onDone} />
      </div>
    )
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="px-8 text-center text-xl font-bold text-balance">
          {name} por {price}
        </DialogTitle>
        <DialogDescription className="text-center">
          Pague com Pix. O plano vale assim que o banco confirmar, por {plan.dias} dias. Não renova sozinho.
        </DialogDescription>
      </DialogHeader>

      {checkout.phase === "creating" ? (
        <div className="grid justify-items-center gap-3 py-4" aria-live="polite">
          <div className="size-52 animate-pulse rounded-2xl bg-black/5" />
          <p className="text-sm text-muted-foreground">Gerando o Pix…</p>
        </div>
      ) : null}

      {checkout.phase === "confirm" ? (
        <div className="grid gap-3" role="alert">
          <p className="rounded-2xl bg-[#FFF3D6] p-4 text-sm leading-relaxed text-[#5c3d00]">
            Antes de pagar, confirme o seu WhatsApp. É por ele que o nosso número reconhece o seu plano.
          </p>
          <Button
            type="button"
            data-testid="plan-confirm-whatsapp"
            className="h-12"
            onClick={() => {
              onDone()
              openConfirmPrompt()
            }}
          >
            Confirmar meu WhatsApp
          </Button>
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

/** Depois do Pix pago: quem veio do editor recebe a figurinha que estava esperando com um toque. */
function PendingStickerAction({ onDone }: { onDone: () => void }) {
  const botDown = useBotDown()
  const botNumber = useBotNumber()
  const [stickerId] = useState(readPendingSticker)
  const href = stickerId && !botDown ? soundStickerChatHref(stickerId, botNumber) : null
  if (!stickerId || !href) {
    return (
      <Button type="button" className="mt-1 h-11 w-full" onClick={onDone}>
        Pronto
      </Button>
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

function formatDay(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })
}
