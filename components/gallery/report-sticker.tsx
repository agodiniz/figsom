"use client"

import { useState, type ReactNode } from "react"
import { toast } from "sonner"
import { useFeedSpot } from "@/components/feed/feed-spot"
import { Spinner } from "@/components/icons/spinner"
import { Button } from "@/components/ui/button"
import { ResponsiveSheet, sheetToast } from "@/components/ui/responsive-sheet"
import { feedRequestContext, trackFeed } from "@/lib/analytics"
import type { FeedStickerLike } from "@/lib/feed-analytics"
import { REPORT_REASONS, type ReportReason } from "@/lib/report-reasons"

const cornerClass =
  "absolute top-2 right-2 z-10 grid size-9 touch-manipulation place-items-center rounded-full bg-black/55 text-white/90 outline-none transition-colors hover:bg-black/70 focus-visible:ring-4 focus-visible:ring-[#25D366]"

/**
 * Bandeirinha no canto da figurinha: abre os motivos e manda a denúncia. `className` e `children` trocam o visual
 * do botão (no modo Assistir ele fica no trilho de ações, com legenda).
 */
export function ReportButton({
  stickerId,
  sticker,
  title,
  poster,
  className = cornerClass,
  children,
}: {
  stickerId: string
  /** A figurinha inteira, para as propriedades do evento de abrir a denúncia (categoria, criador). */
  sticker?: FeedStickerLike
  title: string
  poster: string
  className?: string
  children?: ReactNode
}) {
  const spot = useFeedSpot()
  const [open, setOpenState] = useState(false)
  const setOpen = (next: boolean) => {
    if (next && !open) trackFeed("feed_denuncia_aberta", sticker ?? { id: stickerId, category: null }, spot, { alvo: "figurinha" })
    setOpenState(next)
  }
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [sending, setSending] = useState(false)

  async function send() {
    if (!reason) return
    setSending(true)
    try {
      const response = await fetch(`/api/stickers/${stickerId}/denunciar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, contexto: feedRequestContext(spot) }),
      })
      const body = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        toast.error(body.error ?? "Não deu para mandar agora. Tenta de novo.", sheetToast())
        return
      }
      setOpen(false)
      setReason(null)
      toast.success("Denúncia enviada. Obrigado por avisar.")
    } catch {
      toast.error("Sem conexão. Confere a internet e tenta de novo.", sheetToast())
    } finally {
      setSending(false)
    }
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={setOpen}
      title="Denunciar figurinha"
      description={title}
      media={
        // eslint-disable-next-line @next/next/no-img-element
        <img src={poster} alt="" className="size-14 shrink-0 rounded-2xl bg-[#111B21] object-cover" />
      }
      trigger={
        <button
          type="button"
          aria-label={`Denunciar ${title}`}
          title="Denunciar"
          className={className}
        >
          {children ?? <FlagIcon className="size-4" />}
        </button>
      }
    >
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm text-[#111B21]/70">O que tem de errado nela?</legend>
        {REPORT_REASONS.map((option) => (
          <label
            key={option.id}
            className="flex cursor-pointer items-center gap-3 rounded-2xl bg-white px-4 py-3 text-sm font-medium ring-1 ring-[#111B21]/10 has-[:checked]:ring-2 has-[:checked]:ring-[#25D366]"
          >
            <input
              type="radio"
              name={`report-${stickerId}`}
              value={option.id}
              checked={reason === option.id}
              onChange={() => setReason(option.id)}
              className="size-4 accent-[#1DAA61]"
            />
            {option.label}
          </label>
        ))}
      </fieldset>
      <Button type="button" className="h-12 w-full text-base" onClick={send} disabled={!reason || sending} aria-busy={sending}>
        {sending ? <Spinner /> : null}
        Mandar denúncia
      </Button>
      <p className="-mt-2 text-center text-xs leading-relaxed text-[#111B21]/55">
        A figurinha sai do ar enquanto a gente revisa quando o motivo é grave ou quando várias pessoas denunciam.
      </p>
    </ResponsiveSheet>
  )
}

export function FlagIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 22V4" />
      <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1" />
    </svg>
  )
}
