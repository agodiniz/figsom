"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { TIERS, type CardTier, type Envelope } from "@/lib/card-rules"
import { formatBRL } from "@/lib/format"
import { cn } from "@/lib/utils"

type Pix = { orderId: string; brCode: string; qrCode: string }

/** Escolha do cartão e Pix. Só aparece para quem já está na conta. */
export function CardCheckout({
  cardId,
  prices,
  count,
  envelope,
  onPaid,
}: {
  cardId: string
  prices: Record<CardTier, number>
  /** O que já foi montado: não oferece um cartão que não comporta. */
  count: number
  envelope: Envelope
  onPaid: () => void
}) {
  const [tier, setTier] = useState<CardTier>("presente")
  const [pix, setPix] = useState<Pix | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ text: string; confirm?: boolean } | null>(null)

  const fits = (id: CardTier) => count <= TIERS[id].max && TIERS[id].envelopes.includes(envelope)

  useEffect(() => {
    if (!pix) return
    let stopped = false
    const timer = window.setInterval(async () => {
      const response = await fetch(`/api/cartao/pix?pedido=${pix.orderId}`).catch(() => null)
      const data = (await response?.json().catch(() => null)) as { order?: { status: string } } | null
      if (stopped) return
      if (data?.order?.status === "PAID") {
        window.clearInterval(timer)
        toast.success("Pagamento confirmado. Agora é só gerar o link.")
        onPaid()
      } else if (data?.order?.status === "EXPIRED") {
        setPix(null)
        setError({ text: "O Pix venceu. Gere outro." })
      }
    }, 4000)
    return () => {
      stopped = true
      window.clearInterval(timer)
    }
  }, [pix, onPaid])

  async function pay() {
    setBusy(true)
    setError(null)
    try {
      const response = await fetch("/api/cartao/pix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: cardId, tier }),
      })
      const data = (await response.json()) as {
        error?: string
        confirmar?: boolean
        order?: { id: string }
        pix?: { brCode: string; qrCode: string }
      }
      if (!response.ok || !data.order || !data.pix) {
        setError({ text: data.error ?? "Não deu para gerar o Pix.", confirm: data.confirmar })
        return
      }
      setPix({ orderId: data.order.id, ...data.pix })
    } catch {
      setError({ text: "Sem conexão. Tenta de novo." })
    } finally {
      setBusy(false)
    }
  }

  if (pix) {
    const image = pix.qrCode.startsWith("data:") ? pix.qrCode : `data:image/png;base64,${pix.qrCode}`
    return (
      <div className="grid justify-items-center gap-3 rounded-[1.75rem] bg-white p-5 text-center">
        <p className="font-extrabold">
          {TIERS[tier].name} · {formatBRL(prices[tier] / 100)} no Pix
        </p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image} alt="QR code do Pix" className="size-56" />
        <button
          type="button"
          className="h-12 w-full rounded-full bg-[#25D366] font-extrabold"
          onClick={() =>
            void navigator.clipboard.writeText(pix.brCode).then(
              () => toast.success("Código Pix copiado."),
              () => toast.error("Não consegui copiar."),
            )
          }
        >
          Copiar código Pix
        </button>
        <p className="text-sm text-[#111B21]/65">Assim que o pagamento cair, esta tela avança sozinha.</p>
      </div>
    )
  }

  return (
    <div className="grid gap-3">
      {(Object.keys(TIERS) as CardTier[]).map((id) => (
        <button
          key={id}
          type="button"
          aria-pressed={tier === id}
          disabled={!fits(id)}
          onClick={() => setTier(id)}
          className={cn(
            "rounded-[1.5rem] bg-white p-4 text-left ring-1 ring-[#111B21]/10 disabled:opacity-40",
            tier === id && "ring-4 ring-[#25D366]",
          )}
        >
          <span className="flex items-baseline justify-between gap-2">
            <span className="text-lg font-extrabold">{TIERS[id].name}</span>
            <span className="text-xl font-extrabold text-[#103928]">{formatBRL(prices[id] / 100)}</span>
          </span>
          <span className="mt-1 block text-sm text-[#111B21]/65">{TIERS[id].perks.join(" · ")}</span>
        </button>
      ))}
      {error ? (
        <p role="alert" className="text-sm font-semibold text-[#9b1c1c]">
          {error.text}{" "}
          {error.confirm ? (
            <Link href="/carteira#confirmar" className="underline">
              Confirmar agora
            </Link>
          ) : null}
        </p>
      ) : null}
      <button
        type="button"
        disabled={busy}
        onClick={() => void pay()}
        className="h-14 rounded-full bg-[#25D366] text-base font-extrabold disabled:opacity-50"
      >
        {busy ? "Gerando…" : `Pagar ${formatBRL(prices[tier] / 100)} no Pix`}
      </button>
    </div>
  )
}
