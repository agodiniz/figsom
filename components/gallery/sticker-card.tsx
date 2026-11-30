"use client"

import { useEffect, useRef, useState } from "react"
import { Download, Pause, Play, Volume2 } from "lucide-react"
import { Logo } from "@/components/brand/logo"
import { categoryLabel } from "@/lib/categories"
import { formatSeconds } from "@/lib/format"
import { mediaPath } from "@/lib/media-url"
import { WhatsappSendButton } from "@/components/share/whatsapp-send-button"
import type { Sticker } from "@/lib/types"

export function StickerCard({ sticker }: { sticker: Sticker }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)
  const [broken, setBroken] = useState(false)
  const source = mediaPath(sticker.videoUrl)
  const poster = mediaPath(sticker.thumbnailUrl)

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
    <article id={`figurinha-${sticker.id}`}>
      <div className="relative aspect-square overflow-hidden rounded-2xl bg-[#111B21] shadow-[0_14px_36px_-24px_rgba(17,27,33,0.8)] ring-1 ring-black/5 transition duration-200 hover:-translate-y-0.5">
        {broken ? (
          <div className="grid h-full place-items-center bg-[#008069]">
            <Logo className="size-12" />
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
            className="h-full w-full object-cover"
            onPause={() => setPlaying(false)}
            onPlay={() => setPlaying(true)}
            onError={() => setBroken(true)}
          />
        )}
        <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-[#25D366] px-2 py-1 text-[11px] font-semibold text-[#111B21] shadow-sm">
          <Volume2 className="size-3.5" aria-hidden="true" />
          Som
        </span>
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/75 via-black/25 to-transparent p-2 pt-10">
          <button
            type="button"
            onClick={toggle}
            aria-label={playing ? "Pausar figurinha" : "Tocar figurinha"}
            aria-pressed={playing}
            className="grid size-11 place-items-center rounded-full bg-white text-[#111B21] shadow-sm"
          >
            {playing ? <Pause className="size-4" /> : <Play className="size-4 translate-x-px" />}
          </button>
          <a
            href={mediaPath(sticker.whatsappUrl, true)}
            download={`figurinha-com-audio-${sticker.id}-whatsapp.mp4`}
            aria-label="Baixar para WhatsApp"
            title="Baixar para WhatsApp"
            className="grid size-11 place-items-center rounded-full bg-white/95 text-[#111B21] shadow-sm"
          >
            <Download className="size-4" />
          </a>
        </div>
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2 px-0.5">
        <p className="truncate text-sm font-medium">{sticker.title || "Figurinha"}</p>
        <p className="shrink-0 text-xs text-[#111B21]/55">{formatSeconds(sticker.duration)}</p>
      </div>
      {categoryLabel(sticker.category) ? (
        <p className="mt-1 px-0.5">
          <span className="inline-flex rounded-full bg-[#008069]/10 px-2 py-0.5 text-[11px] font-medium text-[#103928]">
            {categoryLabel(sticker.category)}
          </span>
        </p>
      ) : null}
      <div className="mt-3">
        <WhatsappSendButton
          remoteUrl={mediaPath(sticker.whatsappUrl)}
          downloadHref={mediaPath(sticker.whatsappUrl, true)}
          stickerId={sticker.id}
        />
      </div>
      <a
        href={mediaPath(sticker.whatsappUrl, true)}
        download={`figurinha-com-audio-${sticker.id}-whatsapp.mp4`}
        className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[#008069]"
      >
        Baixar para WhatsApp
        <Download className="size-4" aria-hidden="true" />
      </a>
      {sticker.duration > 5 ? (
        <p className="mt-0.5 text-[11px] leading-snug text-[#111B21]/55">Arquivo com os 5 segundos iniciais.</p>
      ) : null}
    </article>
  )
}
