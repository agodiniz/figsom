"use client"

import { useEffect, useState, type ReactNode } from "react"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { CheckIcon } from "@/components/icons/check"
import { CoffeeIcon } from "@/components/icons/coffee"
import { HeartIcon } from "@/components/icons/heart"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { COFFEE_COUNTS, COFFEE_PRICE, type CoffeeCount } from "@/lib/donation"
import { formatBRL } from "@/lib/format"
import { cn } from "@/lib/utils"

type Choice = CoffeeCount | "custom" | "open"

type PixResponse = {
  enabled?: boolean
  payload?: string
  qrDataUrl?: string
  error?: string
  amount?: number | null
}

export function DonationButton({ appearance = "header" }: { appearance?: "header" | "footer" }) {
  return (
    <DonationDialog>
      <Button
        type="button"
        aria-label="Pague um café"
        variant={appearance === "header" ? "outline" : "default"}
        className={cn(
          "h-11",
          appearance === "header" && "hidden border-[#25D366]/40 bg-[#E6FFDA] text-[#103928] hover:bg-[#d4f8c4] sm:inline-flex",
          appearance === "footer" && "h-12 w-full bg-[#25D366] sm:h-11 sm:w-auto sm:self-start px-5 text-[#111B21] hover:bg-[#1ebe5d]",
        )}
      >
        <AnimatedIcon icon={CoffeeIcon} size={16} />
        <span>Pague um café</span>
      </Button>
    </DonationDialog>
  )
}

/** Abre o Pix a partir de qualquer gatilho. `coffees` deixa a quantidade de cafés já escolhida. */
export function DonationDialog({ children, coffees = 1 }: { children: ReactNode; coffees?: CoffeeCount }) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <DonationForm active={open} initial={coffees} />
      </DialogContent>
    </Dialog>
  )
}

function DonationForm({ active, initial }: { active: boolean; initial: CoffeeCount }) {
  const [choice, setChoice] = useState<Choice>(initial)
  const [custom, setCustom] = useState("")
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)
  const [result, setResult] = useState<PixResponse | null>(null)
  const amount = amountFor(choice, custom)

  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      if (amount === undefined) {
        setResult(null)
        setLoading(false)
        return
      }
      setLoading(true)
      setCopied(false)
      try {
        const params = new URLSearchParams()
        if (amount != null) params.set("amount", amount.toFixed(2))
        const response = await fetch(`/api/pix?${params.toString()}`, { signal: controller.signal })
        const data = (await response.json()) as PixResponse
        if (!response.ok) {
          setResult({ error: data.error ?? "Não consegui gerar o QR." })
        } else {
          setResult(data)
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return
        setResult({ error: "Não consegui gerar o QR agora." })
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, choice === "custom" ? 350 : 0)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [active, amount, choice])

  async function copy() {
    if (!result?.payload) return
    try {
      await navigator.clipboard.writeText(result.payload)
      setCopied(true)
      toast.success("Código Pix copiado.")
    } catch {
      toast.error("Não deu para copiar. Seleciona o código e copia na mão.")
    }
  }

  return (
    <>
      <DialogHeader>
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-[#E6FFDA] text-[#103928]" aria-hidden="true">
          <AnimatedIcon icon={CoffeeIcon} size={28} autoplay />
        </span>
        <DialogTitle className="text-center text-xl font-bold">Pague um café</DialogTitle>
        <DialogDescription className="text-center">
          O site é grátis, sem anúncio e sem conta. O café ajuda a pagar o servidor do bot e o espaço da galeria.
        </DialogDescription>
      </DialogHeader>

      <div className="flex items-center justify-center gap-2 rounded-3xl bg-[#FCF5EB] p-3" role="group" aria-label="Quantos cafés">
        <span className="text-3xl" aria-hidden="true">☕</span>
        <span className="text-lg font-semibold text-[#111B21]/40" aria-hidden="true">×</span>
        {COFFEE_COUNTS.map((count) => (
          <CoffeeChip key={count} count={count} selected={choice === count} onSelect={setChoice} />
        ))}
      </div>
      <p className="-mt-1 text-center text-sm text-[#111B21]/70">
        {typeof choice === "number" ? (
          <>
            {choice} {choice === 1 ? "café" : "cafés"} de {formatBRL(COFFEE_PRICE)} ={" "}
            <strong className="text-[#111B21]">{formatBRL(choice * COFFEE_PRICE)}</strong>
          </>
        ) : (
          "Escolha 1, 3 ou 5 cafés, ou outro valor abaixo."
        )}
      </p>

      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Outro valor">
        <ChoiceButton current={choice} value="custom" onSelect={setChoice}>
          Outro valor
        </ChoiceButton>
        <ChoiceButton current={choice} value="open" onSelect={setChoice}>
          Valor livre
        </ChoiceButton>
      </div>

      {choice === "custom" ? (
        <label className="grid gap-1.5 text-sm font-medium">
          Valor
          <Input
            inputMode="decimal"
            placeholder="15,00"
            value={custom}
            onChange={(event) => setCustom(event.target.value)}
            className="h-11"
            aria-describedby="pix-valor-ajuda"
          />
          <span id="pix-valor-ajuda" className="font-normal text-muted-foreground">
            Entre R$ 1 e R$ 500.
          </span>
        </label>
      ) : null}

      {choice === "open" ? (
        <p className="text-sm text-muted-foreground">No app do banco você escolhe o valor.</p>
      ) : null}

      <PixPreview loading={loading} result={result} amount={amount} copied={copied} onCopy={copy} />
    </>
  )
}

function CoffeeChip({
  count,
  selected,
  onSelect,
}: {
  count: CoffeeCount
  selected: boolean
  onSelect: (value: Choice) => void
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={`${count} ${count === 1 ? "café" : "cafés"}`}
      onClick={() => onSelect(count)}
      className={cn(
        "grid size-12 place-items-center rounded-full border-2 text-lg font-bold transition-colors",
        selected
          ? "border-[#103928] bg-[#103928] text-white"
          : "border-[#111B21]/15 bg-white text-[#103928] hover:border-[#103928]/50",
      )}
    >
      {count}
    </button>
  )
}

function ChoiceButton({
  current,
  value,
  onSelect,
  children,
}: {
  current: Choice
  value: Choice
  onSelect: (value: Choice) => void
  children: string
}) {
  const selected = current === value
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => onSelect(value)}
      className={cn(
        "h-11 rounded-full border text-sm font-semibold transition-colors",
        selected
          ? "border-[#008069] bg-[#25D366] text-[#111B21]"
          : "border-black/10 bg-white text-[#111B21] hover:bg-[#f4f6f5]",
      )}
    >
      {children}
    </button>
  )
}

function PixPreview({
  loading,
  result,
  amount,
  copied,
  onCopy,
}: {
  loading: boolean
  result: PixResponse | null
  amount: number | null | undefined
  copied: boolean
  onCopy: () => void
}) {
  if (amount === undefined && !loading) {
    return <p className="text-sm text-muted-foreground">Digita um valor para gerar o código.</p>
  }
  if (loading || !result) {
    return (
      <div className="grid justify-items-center gap-3 py-4" aria-live="polite">
        <div className="size-48 animate-pulse rounded-2xl bg-black/5" />
        <p className="text-sm text-muted-foreground">Gerando QR…</p>
      </div>
    )
  }
  if (result.enabled === false) {
    return (
      <p className="rounded-xl bg-[#f4f6f5] px-3 py-4 text-sm leading-relaxed">
        O Pix deste projeto ainda não foi configurado.
      </p>
    )
  }
  if (!result.payload || !result.qrDataUrl) {
    return <p className="text-sm">{result.error ?? "Não consegui gerar o QR agora."}</p>
  }

  return (
    <div className="grid gap-3">
      <div className="mx-auto w-52 rounded-2xl bg-white p-3 ring-1 ring-black/10">
        {/* QR is a generated data URL, not a remote image. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={result.qrDataUrl} alt="QR Code Pix para pagar um café" className="h-auto w-full" />
      </div>
      <p className="text-center text-sm font-medium">
        {amount == null ? "Valor livre" : formatBRL(amount)}
      </p>
      <label className="grid gap-1.5 text-sm font-medium">
        Código Pix
        <textarea
          readOnly
          value={result.payload}
          rows={3}
          className="w-full resize-none rounded-xl border border-input bg-white px-3 py-2 font-mono text-xs leading-relaxed"
          onFocus={(event) => event.currentTarget.select()}
        />
      </label>
      <Button type="button" onClick={onCopy} className="h-11">
        {copied ? <AnimatedIcon icon={CheckIcon} size={16} autoplay /> : null}
        {copied ? "Copiado" : "Copiar código"}
      </Button>
      <p className="text-center text-xs leading-relaxed text-muted-foreground">
        Abra o app do banco, escolha Pix copia e cola e cole o código.
      </p>
      <div className="flex items-center justify-center gap-1.5 text-center text-sm font-medium text-[#008069]">
        <AnimatedIcon icon={HeartIcon} size={16} autoplay />
        Valeu demais pelo apoio!
      </div>
    </div>
  )
}

function amountFor(choice: Choice, custom: string): number | null | undefined {
  if (typeof choice === "number") return choice * COFFEE_PRICE
  if (choice === "open") return null
  const normalized = custom.trim().replace(",", ".")
  if (!normalized) return undefined
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return undefined
  const value = Math.round(Number(normalized) * 100) / 100
  if (value < 1 || value > 500) return undefined
  return value
}
