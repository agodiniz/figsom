"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { AudioLinesIcon } from "@/components/icons/audio-lines"
import { CheckIcon } from "@/components/icons/check"
import { CircleCheckIcon } from "@/components/icons/circle-check"
import { RotateCCWIcon } from "@/components/icons/rotate-ccw"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { CREDIT_PACKAGES, discountPercent, pricePerCredit, type CreditPackage } from "@/lib/credit-packages"
import { formatBRL } from "@/lib/format"
import { cn } from "@/lib/utils"

type OrderStatus = "PENDING" | "PAID" | "EXPIRED" | "REFUNDED" | "FAILED"

type Checkout =
  | { phase: "creating" }
  | { phase: "error"; message: string }
  | { phase: "waiting"; orderId: string; brCode: string; qrCode: string; expiresAt: string }
  | { phase: "paid"; balance: number | null }
  | { phase: "expired" }

const POLL_MS = 4000

/** Lista de pacotes. Tocar num pacote abre o Pix, que espera o pagamento e confirma sozinho. */
export function CreditStore() {
  const [selected, setSelected] = useState<CreditPackage | null>(null)

  return (
    <>
      <ul className="grid gap-3" aria-label="Pacotes de créditos">
        {CREDIT_PACKAGES.map((pack) => (
          <li key={pack.id} className={cn(pack.featured && "pt-3")}>
            <PackageButton pack={pack} onSelect={() => setSelected(pack)} />
          </li>
        ))}
      </ul>
      <Dialog open={selected !== null} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent>{selected ? <PixCheckout key={selected.id} pack={selected} /> : null}</DialogContent>
      </Dialog>
    </>
  )
}

function PackageButton({ pack, onSelect }: { pack: CreditPackage; onSelect: () => void }) {
  const discount = discountPercent(pack)
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-label={`${pack.credits} figurinhas por ${formatBRL(pack.amountCents / 100)}`}
      className={cn(
        "relative flex w-full items-center gap-3 rounded-[1.5rem] bg-white p-4 text-left outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-[#25D366] sm:gap-4 sm:p-5",
        pack.featured
          ? "shadow-[0_14px_40px_-24px_rgba(0,128,105,0.9)] ring-2 ring-[#25D366]"
          : "shadow-[0_10px_30px_-22px_rgba(17,27,33,0.6)] ring-1 ring-[#111B21]/8",
      )}
    >
      {pack.featured ? (
        <span className="absolute -top-3 right-5 rounded-full bg-[#25D366] px-3 py-1 text-xs font-bold tracking-wide text-[#103928] uppercase">
          Mais escolhido
        </span>
      ) : null}
      <span
        className={cn(
          "grid size-12 shrink-0 place-items-center rounded-full",
          pack.featured ? "bg-[#25D366] text-[#103928]" : "bg-[#E6FFDA] text-[#008069]",
        )}
        aria-hidden="true"
      >
        <AnimatedIcon icon={AudioLinesIcon} size={24} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-bold">{pack.credits} figurinhas</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm text-[#111B21]/65">
          {formatBRL(pricePerCredit(pack))} cada
          {discount > 0 ? (
            <span className="rounded-full bg-[#E6FFDA] px-2 py-0.5 text-xs font-bold text-[#008069]">-{discount}%</span>
          ) : null}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block text-xl font-bold text-[#008069] sm:text-2xl">{formatBRL(pack.amountCents / 100)}</span>
        <span className="text-xs font-semibold text-[#111B21]/55">no Pix</span>
      </span>
    </button>
  )
}

function PixCheckout({ pack }: { pack: CreditPackage }) {
  const router = useRouter()
  const [checkout, setCheckout] = useState<Checkout>({ phase: "creating" })
  const [copied, setCopied] = useState(false)
  const started = useRef(false)

  const create = useCallback(async () => {
    setCheckout({ phase: "creating" })
    setCopied(false)
    try {
      const response = await fetch("/api/creditos/pix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pacote: pack.id }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || !data.pix) {
        setCheckout({ phase: "error", message: data.error ?? "Não deu para gerar o Pix agora." })
        return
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
  }, [pack.id])

  useEffect(() => {
    if (started.current) return
    started.current = true
    void create()
  }, [create])

  const orderId = checkout.phase === "waiting" ? checkout.orderId : null

  useEffect(() => {
    if (!orderId) return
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
          setCheckout({ phase: "paid", balance: data.balance })
          router.refresh()
        } else if (data.order.status !== "PENDING") {
          setCheckout({ phase: "expired" })
        }
      } catch {
        // Sem rede: tenta de novo na próxima volta.
      } finally {
        busy = false
      }
    }
    const timer = window.setInterval(poll, POLL_MS)
    // Quem paga no celular sai para o app do banco. Ao voltar, confere na hora.
    const onVisible = () => document.visibilityState === "visible" && void poll()
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      stopped = true
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [orderId, router])

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      toast.success("Código Pix copiado.")
    } catch {
      toast.error("Não deu para copiar. Seleciona o código e copia na mão.")
    }
  }

  const price = formatBRL(pack.amountCents / 100)

  if (checkout.phase === "paid") {
    return (
      <div className="grid justify-items-center gap-3 py-2 text-center" aria-live="polite">
        <span className="grid size-16 place-items-center rounded-full bg-[#25D366] text-[#103928]">
          <AnimatedIcon icon={CircleCheckIcon} size={32} autoplay />
        </span>
        <DialogTitle className="text-xl font-bold">Pagamento confirmado!</DialogTitle>
        <DialogDescription>
          {pack.credits} figurinhas entraram na sua conta.
          {checkout.balance !== null ? ` Agora você tem ${checkout.balance}.` : null}
        </DialogDescription>
        <p className="text-sm text-[#111B21]/65">Peça pelo bot no WhatsApp: cada figurinha com som usa 1 crédito.</p>
      </div>
    )
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-center text-xl font-bold">
          {pack.credits} figurinhas por {price}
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
            {/* O QR vem como data URL da AbacatePay, não é imagem remota. */}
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
            Pode deixar esta tela aberta: ela confirma sozinha.
          </p>
        </div>
      ) : null}
    </>
  )
}

function formatTime(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "30 minutos"
  return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
}

/** Os três avisos de baixo, iguais em toda compra. */
export function CreditPerks() {
  const perks = [
    { title: "Pix cai na hora", text: "Os créditos entram em segundos." },
    { title: "Sem assinatura", text: "Paga uma vez, sem cobrança todo mês." },
    { title: "Nunca expiram", text: "Use quando quiser." },
  ]
  return (
    <ul className="grid grid-cols-3 gap-2 text-center">
      {perks.map((perk) => (
        <li key={perk.title} className="grid justify-items-center gap-1 rounded-2xl bg-white/60 p-3 ring-1 ring-[#111B21]/6">
          <span className="text-[#008069]" aria-hidden="true">
            <AnimatedIcon icon={CircleCheckIcon} size={20} />
          </span>
          <span className="text-sm font-semibold">{perk.title}</span>
          <span className="hidden text-xs text-[#111B21]/60 sm:block">{perk.text}</span>
        </li>
      ))}
    </ul>
  )
}
