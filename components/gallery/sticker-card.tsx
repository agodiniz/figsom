"use client"

import { useEffect, useRef, useState } from "react"
import { Download, Pause, Play, Volume2 } from "lucide-react"
import { Logo } from "@/components/brand/logo"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { WhatsappSendButton } from "@/components/share/whatsapp-send-button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { categoryLabel } from "@/lib/categories"
import { formatSeconds } from "@/lib/format"
import { mediaPath } from "@/lib/media-url"
import type { Sticker } from "@/lib/types"

/**
 * Card da galeria: a prévia inteira toca com som, e o card tem só duas ações. "Mandar no WhatsApp" abre
 * uma folha com as opções e a explicação de cada uma, em vez de repetir os textos em todo card.
 */
export function StickerCard({ sticker }: { sticker: Sticker }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)
  const [broken, setBroken] = useState(false)
  const source = mediaPath(sticker.videoUrl)
  const poster = mediaPath(sticker.thumbnailUrl)
  const title = sticker.title || "Figurinha"
  const category = categoryLabel(sticker.category)
  const downloadHref = mediaPath(sticker.whatsappUrl, true)
  const downloadName = `figurinha-com-audio-${sticker.id}-whatsapp.mp4`

  useEffect(() => {
    const onOther = (event: Event) => {
      const id = (event as CustomEvent<string>).detail
      if (id !== sticker.id) {
        videoRef.current?.pause()
        setPlaying(false)
      }
    }
    window.addEventListener("figsom:play", onOther)
    return () => window.removeEventListener("figsom:play", onOther)
  }, [sticker.id])

  async function toggle() {
    const video = videoRef.current
    if (!video) return
    if (video.paused) {
      window.dispatchEvent(new CustomEvent("figsom:play", { detail: sticker.id }))
      try {
        await video.play()
        setPlaying(true)
      } catch {
        setPlaying(false)
      }
      return
    }
    video.pause()
    setPlaying(false)
  }

  return (
    <article id={`figurinha-${sticker.id}`} className="group flex h-full flex-col">
      <div className="relative aspect-square overflow-hidden rounded-[1.75rem] bg-[#111B21] shadow-[0_14px_36px_-24px_rgba(17,27,33,0.8)] ring-1 ring-black/5">
        {broken ? (
          <div className="grid h-full place-items-center bg-[#E6FFDA]">
            <Logo className="size-14" />
          </div>
        ) : (
          <video
            ref={videoRef}
            src={source}
            poster={poster}
            playsInline
            muted={false}
            loop
            preload="none"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            onPause={() => setPlaying(false)}
            onPlay={() => setPlaying(true)}
            onError={() => setBroken(true)}
          />
        )}

        <button
          type="button"
          onClick={toggle}
          disabled={broken}
          aria-label={playing ? `Pausar ${title}` : `Tocar ${title} com som`}
          aria-pressed={playing}
          className="absolute inset-0 grid place-items-center outline-none focus-visible:ring-4 focus-visible:ring-[#25D366] focus-visible:ring-inset"
        >
          <span
            className={`grid size-14 place-items-center rounded-full bg-white/95 text-[#111B21] shadow-lg transition-all duration-200 ${
              playing ? "scale-75 opacity-0 group-hover:opacity-100" : "group-hover:scale-105"
            }`}
          >
            {playing ? <Pause className="size-6" /> : <Play className="size-6 translate-x-0.5" />}
          </span>
        </button>

        <span className="pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-[#25D366] px-2 py-1 text-[11px] font-semibold text-[#111B21] shadow-sm">
          {playing ? <PlayingBars /> : <Volume2 className="size-3.5" aria-hidden="true" />}
          {playing ? "Tocando" : "Som"}
        </span>
        <span className="pointer-events-none absolute top-2.5 right-2.5 rounded-full bg-black/55 px-2 py-1 text-[11px] font-semibold text-white">
          {formatSeconds(sticker.duration)}
        </span>
      </div>

      <div className="mt-2.5 flex min-w-0 flex-1 flex-col px-0.5">
        <p className="truncate font-semibold text-[#111B21]" title={title}>
          {title}
        </p>
        {category ? <p className="truncate text-xs text-[#111B21]/55">{category}</p> : null}
      </div>

      <div className="mt-2.5 flex items-center gap-2">
        <Dialog>
          <DialogTrigger asChild>
            <button
              type="button"
              data-testid="send-sticker"
              className="inline-flex h-11 min-w-0 flex-1 touch-manipulation items-center justify-center gap-1.5 rounded-full bg-[#25D366] px-3 text-sm font-semibold text-[#111B21] transition-colors hover:bg-[#1ebe5d]"
            >
              <WhatsappIcon className="size-[18px] shrink-0" />
              <span className="truncate">
                Mandar<span className="hidden sm:inline"> no WhatsApp</span>
              </span>
            </button>
          </DialogTrigger>
          <DialogContent className="top-auto bottom-0 max-w-full translate-y-0 gap-5 rounded-t-[2rem] rounded-b-none p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:top-1/2 sm:bottom-auto sm:max-w-md sm:-translate-y-1/2 sm:rounded-[2rem] sm:p-6">
            <span className="mx-auto -mt-1 block h-1 w-10 rounded-full bg-[#111B21]/15 sm:hidden" aria-hidden="true" />
            <DialogHeader className="flex-row items-center gap-3 pr-8 text-left">
              {/* Capa já servida pela galeria; não vale passar pelo otimizador de imagens. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={poster} alt="" className="size-14 shrink-0 rounded-2xl bg-[#111B21] object-cover" />
              <div className="min-w-0">
                <DialogTitle className="truncate text-lg font-bold">{title}</DialogTitle>
                <DialogDescription>Como você quer mandar no WhatsApp?</DialogDescription>
              </div>
            </DialogHeader>
            <WhatsappSendButton
              variant="sheet"
              remoteUrl={mediaPath(sticker.whatsappUrl)}
              downloadHref={downloadHref}
              downloadName={downloadName}
              stickerId={sticker.id}
            />
            {sticker.duration > 5 ? (
              <p className="-mt-2 text-center text-xs text-[#111B21]/55">
                No WhatsApp vão os 5 segundos iniciais, vídeo e som juntos.
              </p>
            ) : null}
          </DialogContent>
        </Dialog>
        <a
          href={downloadHref}
          download={downloadName}
          aria-label={`Baixar ${title}`}
          title="Baixar"
          className="grid size-11 shrink-0 touch-manipulation place-items-center rounded-full border border-[#111B21] bg-white text-[#111B21] transition-colors hover:bg-[#111B21]/5"
        >
          <Download className="size-4" aria-hidden="true" />
        </a>
      </div>
    </article>
  )
}

function PlayingBars() {
  return (
    <svg viewBox="0 0 14 14" className="figsom-wave size-3.5" fill="currentColor" aria-hidden="true">
      <rect x="1" y="4" width="2.2" height="6" rx="1.1" />
      <rect x="4.6" y="1.5" width="2.2" height="11" rx="1.1" style={{ animationDelay: "120ms" }} />
      <rect x="8.2" y="3" width="2.2" height="8" rx="1.1" style={{ animationDelay: "240ms" }} />
      <rect x="11.6" y="5" width="2.2" height="4" rx="1.1" style={{ animationDelay: "80ms" }} />
    </svg>
  )
}
