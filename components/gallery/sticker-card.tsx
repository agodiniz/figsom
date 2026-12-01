"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { toast } from "sonner"
import { Logo } from "@/components/brand/logo"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { VolumeOffIcon, VolumeOnIcon } from "@/components/icons/custom"
import { DownloadIcon } from "@/components/icons/download"
import { LinkIcon } from "@/components/icons/link"
import { SaveToPackIcon } from "@/components/packs/save-to-pack"
import { WhatsappSendButton } from "@/components/share/whatsapp-send-button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { formatClock } from "@/lib/format"
import { mediaPath } from "@/lib/media-url"
import { galleryStickerUrl } from "@/lib/whatsapp-share"
import type { Sticker } from "@/lib/types"

/**
 * Card da galeria: a figurinha toca sem som quando aparece na tela; tocar nela liga o som (e cala as
 * outras). Embaixo, uma barra de ícones: mandar no WhatsApp, baixar, compartilhar o link e salvar num
 * pacote. `packAction` troca o último ícone (dentro de um pacote, vira "tirar do pacote").
 */
export function StickerCard({ sticker, packAction }: { sticker: Sticker; packAction?: (actionClass: string) => ReactNode }) {
  const cardRef = useRef<HTMLElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [sound, setSound] = useState(false)
  const [broken, setBroken] = useState(false)
  const [posterBroken, setPosterBroken] = useState(false)
  const source = mediaPath(sticker.videoUrl)
  const poster = mediaPath(sticker.thumbnailUrl)
  const title = sticker.title || "Figurinha"
  const downloadHref = mediaPath(sticker.whatsappUrl, true)
  const downloadName = `figurinha-com-audio-${sticker.id}-whatsapp.mp4`

  // Prévia sem som enquanto o card está visível; fora da tela, pausa e cala.
  useEffect(() => {
    const node = cardRef.current
    const video = videoRef.current
    if (!node || !video || typeof IntersectionObserver === "undefined") return
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (!calm) void video.play().catch(() => undefined)
          return
        }
        video.pause()
        video.muted = true
        setSound(false)
      },
      { threshold: 0.6 },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const onOther = (event: Event) => {
      if ((event as CustomEvent<string>).detail === sticker.id || !videoRef.current) return
      videoRef.current.muted = true
      setSound(false)
    }
    window.addEventListener("figsom:play", onOther)
    return () => window.removeEventListener("figsom:play", onOther)
  }, [sticker.id])

  async function toggleSound() {
    const video = videoRef.current
    if (!video) return
    if (sound) {
      video.muted = true
      setSound(false)
      return
    }
    window.dispatchEvent(new CustomEvent("figsom:play", { detail: sticker.id }))
    video.muted = false
    video.currentTime = 0
    try {
      await video.play()
      setSound(true)
    } catch {
      video.muted = true
      setSound(false)
    }
  }

  async function shareLink() {
    const url = galleryStickerUrl(sticker.id)
    if (navigator.share) {
      try {
        await navigator.share({ title, text: "Olha essa figurinha com áudio", url })
        return
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      toast.success("Link copiado.")
    } catch {
      toast.error("Não deu para copiar o link.")
    }
  }

  return (
    <article
      ref={cardRef}
      id={`figurinha-${sticker.id}`}
      className="group overflow-hidden rounded-[1.5rem] bg-white shadow-[0_10px_30px_-22px_rgba(17,27,33,0.6)] ring-1 ring-[#111B21]/8"
    >
      <div className="relative aspect-square overflow-hidden bg-[#111B21]">
        {broken && posterBroken ? (
          <div className="grid h-full place-items-center bg-[#E6FFDA]">
            <Logo className="size-14" />
          </div>
        ) : broken ? (
          // O vídeo não abriu neste aparelho: fica a capa, que já estava na tela.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={poster} alt="" className="h-full w-full object-cover" onError={() => setPosterBroken(true)} />
        ) : (
          <video
            ref={videoRef}
            src={source}
            poster={poster}
            playsInline
            muted
            loop
            preload="none"
            className="h-full w-full object-cover"
            onError={() => setBroken(true)}
          />
        )}

        <button
          type="button"
          onClick={toggleSound}
          disabled={broken}
          aria-label={sound ? `Tirar o som de ${title}` : `Ouvir ${title}`}
          aria-pressed={sound}
          className="absolute inset-0 flex flex-col justify-between p-2.5 text-left outline-none focus-visible:ring-4 focus-visible:ring-[#25D366] focus-visible:ring-inset"
        >
          <span
            className={`inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-semibold tabular-nums backdrop-blur-md transition-colors ${
              sound ? "bg-[#25D366] text-[#111B21]" : "bg-black/45 text-white"
            }`}
          >
            <AnimatedIcon key={String(sound)} icon={sound ? VolumeOnIcon : VolumeOffIcon} size={16} autoplay />
            {formatClock(sticker.duration)}
          </span>
          <span className="-mx-2.5 -mb-2.5 truncate bg-gradient-to-t from-black/70 to-transparent px-3 pt-8 pb-2.5 text-[13px] font-semibold text-white">
            {title}
          </span>
        </button>
      </div>

      <div className="grid grid-cols-4 border-t border-[#111B21]/8">
        <Dialog>
          <DialogTrigger asChild>
            <button
              type="button"
              data-testid="send-sticker"
              aria-label={`Mandar ${title} no WhatsApp`}
              title="Mandar no WhatsApp"
              className={`group/send ${actionClass}`}
            >
              <WhatsappIcon className="size-[22px] text-[#1DAA61] transition-transform duration-200 group-hover/send:scale-110 group-active/send:scale-95" />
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
        <a href={downloadHref} download={downloadName} aria-label={`Baixar ${title}`} title="Baixar" className={actionClass}>
          <AnimatedIcon icon={DownloadIcon} />
        </a>
        <button type="button" onClick={shareLink} aria-label={`Compartilhar o link de ${title}`} title="Compartilhar link" className={actionClass}>
          <AnimatedIcon icon={LinkIcon} />
        </button>
        {packAction ? packAction(actionClass) : <SaveToPackIcon stickerId={sticker.id} title={title} className={actionClass} />}
      </div>
    </article>
  )
}

const actionClass =
  "grid h-12 touch-manipulation place-items-center text-[#111B21]/75 outline-none transition-colors hover:bg-[#111B21]/5 hover:text-[#111B21] focus-visible:bg-[#111B21]/5"
