"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { Check, Lock, RotateCcw } from "lucide-react"
import { ReceiveAction } from "@/components/editor/publish-status"
import { mediaPath, mediaSrc } from "@/lib/media-url"
import type { Sticker } from "@/lib/types"

/**
 * /criar?pronta=<id>: a figurinha que a pessoa acabou de criar, de volta depois de entrar na conta (às vezes em
 * outro navegador, sem o vídeo local). Mostra a figurinha pronta com o "Receber no WhatsApp" na frente; com
 * `?receber=1`, o envio continua sozinho. O editor fica embaixo, para fazer outra.
 */
export function ReadySticker({ sticker }: { sticker: Sticker }) {
  const router = useRouter()
  const [shown, setShown] = useState(true)
  if (!shown) return null
  const title = sticker.title?.trim() || "Sua figurinha"
  const seconds = Math.round(sticker.duration)
  return (
    <section
      data-testid="ready-sticker"
      className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-start"
    >
      <h2 className="text-center text-base font-bold lg:col-span-2 lg:text-left lg:text-xl lg:font-extrabold">Figurinha pronta</h2>
      <div className="mx-auto w-full max-w-[440px]">
        <video
          src={mediaSrc(sticker.videoUrl)}
          playsInline
          autoPlay
          muted
          loop
          controls
          className="aspect-square w-full rounded-[1.75rem] bg-[#111B21]"
        />
      </div>
      <div className="mx-auto grid w-full min-w-0 max-w-[440px] grid-cols-[minmax(0,1fr)] content-start gap-3 lg:mx-0">
        <div className="grid min-w-0 gap-1.5">
          <div className="flex min-w-0 items-baseline justify-between gap-3">
            <p className="min-w-0 truncate text-lg font-extrabold">{title}</p>
            <p className="shrink-0 text-xs text-[#111B21]/55 tabular-nums">
              {sticker.category ? `#${sticker.category} · ` : ""}0:{String(seconds).padStart(2, "0")}
            </p>
          </div>
          <p className="flex items-center gap-1.5 text-sm font-semibold text-[#008069]">
            {sticker.isPrivate ? <Lock size={15} aria-hidden="true" /> : <Check size={15} aria-hidden="true" />}
            {sticker.isPrivate ? "Salva como privada. Está em Minhas figurinhas." : "Publicada. Já está no feed."}
          </p>
        </div>
        <ReceiveAction
          publish={{ status: "published", id: sticker.id }}
          downloadHref={mediaPath(sticker.whatsappUrl, true)}
          comSelo={false}
          resume
        />
        <div className="flex flex-wrap items-center justify-center gap-x-6">
          <button
            type="button"
            className="inline-flex h-11 items-center gap-1.5 text-sm font-semibold text-[#008069] underline-offset-4 hover:underline"
            onClick={() => {
              setShown(false)
              router.replace("/criar")
            }}
          >
            <RotateCcw size={16} aria-hidden="true" />
            Fazer outra
          </button>
          <Link href="/figurinhas" className="inline-flex h-11 items-center text-sm font-semibold text-[#008069] underline-offset-4 hover:underline">
            Minhas figurinhas
          </Link>
        </div>
      </div>
    </section>
  )
}
