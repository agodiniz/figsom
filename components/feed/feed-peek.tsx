"use client"

import { motion } from "motion/react"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { CommentPreview } from "@/components/feed/comments"
import { FeedSpotProvider } from "@/components/feed/feed-spot"
import { StickerActions } from "@/components/feed/sticker-actions"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { VolumeOffIcon, VolumeOnIcon } from "@/components/icons/custom"
import { XIcon } from "@/components/icons/x"
import { setSessionSound } from "@/components/feed/feed-watch"
import { formatClock } from "@/lib/format"
import { MEDIA_RETRY_MS, mediaPath, mediaSrc } from "@/lib/media-url"
import { CoverFallback } from "@/components/stickers/cover-fallback"
import type { Sticker } from "@/lib/types"

/**
 * Prévia do toque longo na grade, como o "peek" do Instagram: a figurinha maior, tocando, com as ações embaixo.
 * Tenta tocar com som; se o navegador não deixar (ainda não houve toque na página), toca muda e o toque liga o som.
 */
export function FeedPeek({
  sticker,
  onClose,
  onWatch,
  extra,
  position = null,
}: {
  sticker: Sticker
  /** Posição da figurinha na lista de onde a prévia abriu (1 = a primeira), para os eventos do PostHog. */
  position?: number | null
  onClose: () => void
  onWatch: () => void
  /** Ação a mais, embaixo de "Assistir em tela cheia" (na página do pacote, "Tirar do pacote"). */
  extra?: ReactNode
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const [muted, setMuted] = useState(true)
  const [viaProxy, setViaProxy] = useState(false)
  const title = sticker.title || "Figurinha"
  const poster = mediaSrc(sticker.thumbnailUrl)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.muted = false
    video
      .play()
      .then(() => setMuted(false))
      .catch(() => {
        video.muted = true
        void video.play().catch(() => undefined)
      })
  }, [viaProxy])

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    closeRef.current?.focus({ preventScroll: true })
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("keydown", onKey)
      previous?.focus({ preventScroll: true })
    }
  }, [onClose])

  function toggleSound() {
    const video = videoRef.current
    if (!video) return
    const next = !muted
    video.muted = next
    setMuted(next)
    if (!next) {
      setSessionSound(true)
      void video.play().catch(() => undefined)
    }
  }

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[60] grid place-items-center bg-black/65 p-5 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <motion.div
        className="w-full max-w-sm overflow-hidden rounded-[2rem] bg-white shadow-2xl"
        initial={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 420, damping: 30 }}
      >
        <div className="relative aspect-square bg-[#111B21]">
          {/* Por baixo: aparece só se nem a capa nem o vídeo abrirem (o <video> vazio é transparente). */}
          <CoverFallback className="absolute inset-0" logoClassName="size-20" />
          <video
            ref={videoRef}
            src={viaProxy ? mediaPath(sticker.videoUrl) : mediaSrc(sticker.videoUrl)}
            poster={poster}
            playsInline
            muted
            loop
            className="absolute inset-0 size-full object-cover"
            onError={() => !viaProxy && window.setTimeout(() => setViaProxy(true), MEDIA_RETRY_MS)}
          />
          <button
            type="button"
            onClick={toggleSound}
            aria-pressed={!muted}
            aria-label={muted ? `Ouvir ${title}` : `Tirar o som de ${title}`}
            className="absolute inset-0 flex items-end p-3 outline-none focus-visible:ring-4 focus-visible:ring-[#25D366] focus-visible:ring-inset"
          >
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold tabular-nums ${
                muted ? "bg-black/60 text-white" : "bg-[#25D366] text-[#111B21]"
              }`}
            >
              <AnimatedIcon key={String(muted)} icon={muted ? VolumeOffIcon : VolumeOnIcon} size={16} autoplay />
              {muted ? "Toque para ouvir" : formatClock(sticker.duration)}
            </span>
          </button>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Fechar a prévia"
            className="absolute top-3 right-3 grid size-10 place-items-center rounded-full bg-black/55 text-white outline-none focus-visible:ring-4 focus-visible:ring-[#25D366]"
          >
            <AnimatedIcon icon={XIcon} size={18} />
          </button>
        </div>
        <div className="grid gap-3 p-4">
          <div className="grid gap-1.5">
            <p className="truncate text-base font-bold">{title}</p>
            <CommentPreview sticker={sticker} tone="light" />
          </div>
          <FeedSpotProvider value={{ superficie: "previa", posicao: position }}>
            <StickerActions sticker={sticker} poster={poster} layout="row" />
          </FeedSpotProvider>
          <button
            type="button"
            onClick={onWatch}
            className="h-12 rounded-full bg-[#111B21] text-sm font-semibold text-white outline-none focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
          >
            Assistir em tela cheia
          </button>
          {extra}
        </div>
      </motion.div>
    </motion.div>
  )
}
