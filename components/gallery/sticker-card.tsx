"use client"

import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { VolumeOffIcon, VolumeOnIcon } from "@/components/icons/custom"
import { LinkIcon } from "@/components/icons/link"
import { SaveToPackIcon } from "@/components/packs/save-to-pack"
import { ReportButton } from "@/components/gallery/report-sticker"
import { WhatsappSendButton } from "@/components/share/whatsapp-send-button"
import { ResponsiveSheet } from "@/components/ui/responsive-sheet"
import { useBotDown, useBotNumber } from "@/hooks/use-bot-down"
import { formatClock } from "@/lib/format"
import { MEDIA_RETRY_MS, mediaPath, mediaSrc, thumbSrc } from "@/lib/media-url"
import { CoverFallback } from "@/components/stickers/cover-fallback"
import { soundStickerChatHref } from "@/lib/whatsapp-bot"
import { useBotRequest } from "@/components/credits/create-quota"
import { shareSticker } from "@/lib/share-sticker"
import type { Sticker } from "@/lib/types"

/**
 * Card da galeria. A capa é uma imagem leve; o <video> só existe enquanto o card está na tela (fora dela é
 * desmontado e libera o decodificador). Em aparelho fraco ou rede econômica, a prévia não toca sozinha:
 * só ao tocar, já com som. Embaixo, a barra de ícones: mandar no WhatsApp (abre o bot com a figurinha),
 * compartilhar o link e salvar num pacote. `packAction` troca o último ícone (dentro de um pacote, vira
 * "tirar do pacote"). Figurinha privada ganha o selo e perde o link do feed. `footer` é uma linha extra
 * embaixo da barra.
 */
export function StickerCard({
  sticker,
  packAction,
  footer,
  reportable = true,
}: {
  sticker: Sticker
  packAction?: (actionClass: string) => ReactNode
  footer?: ReactNode
  /** Mostra "Denunciar". Fica de fora nas figurinhas da própria pessoa. */
  reportable?: boolean
}) {
  const cardRef = useRef<HTMLElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [near, setNear] = useState(false)
  const [sound, setSound] = useState(false)
  const [broken, setBroken] = useState(false)
  const [viaProxy, setViaProxy] = useState(false)
  const [posterViaProxy, setPosterViaProxy] = useState(false)
  const [posterBroken, setPosterBroken] = useState(false)
  // O <video> fica invisível até ter o primeiro quadro: antes disso o Chrome pinta preto por cima da capa.
  const [videoReady, setVideoReady] = useState(false)
  // Direto do Blob (CDN, sem passar pelo servidor); se falhar, tenta pelo /api/media.
  const source = viaProxy ? mediaPath(sticker.videoUrl) : mediaSrc(sticker.videoUrl)
  const poster = posterViaProxy ? mediaPath(sticker.thumbnailUrl) : thumbSrc(sticker.thumbnailUrl, 384)
  const title = sticker.title || "Figurinha"
  const botDown = useBotDown()
  const botNumber = useBotNumber()
  const botHref = botDown ? null : soundStickerChatHref(sticker.id, botNumber)
  const request = useBotRequest({
    stickerId: sticker.id,
    number: botNumber,
    lugar: "feed_card",
  })
  const showVideo = near && !broken

  // Perto da tela, o <video> existe (sem baixar nada: preload="none"); longe, sai do DOM.
  useEffect(() => {
    const node = cardRef.current
    if (!node || typeof IntersectionObserver === "undefined") {
      setNear(true)
      return
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        setNear(entry.isIntersecting)
        if (!entry.isIntersecting) {
          setSound(false)
          setVideoReady(false)
        }
      },
      { rootMargin: "300px 0px" },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  // Prévia muda enquanto o card está bem visível, só em aparelho que aguenta; saindo da tela, pausa e cala.
  useEffect(() => {
    const node = cardRef.current
    if (!node || !showVideo || typeof IntersectionObserver === "undefined") return
    const autoplay = canAutoplayPreviews()
    const observer = new IntersectionObserver(
      ([entry]) => {
        const video = videoRef.current
        if (!video) return
        if (entry.isIntersecting) {
          if (autoplay) void video.play().catch(() => undefined)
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
  }, [showVideo])

  useEffect(() => {
    const onOther = (event: Event) => {
      if ((event as CustomEvent<string>).detail === sticker.id || !videoRef.current) return
      videoRef.current.muted = true
      setSound(false)
    }
    window.addEventListener("figsom:play", onOther)
    return () => window.removeEventListener("figsom:play", onOther)
  }, [sticker.id])

  // O play com som precisa acontecer dentro do toque (o Safari do iPhone barra depois).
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

  const shareLink = () => shareSticker(sticker.id, title)

  return (
    <article
      ref={cardRef}
      id={`figurinha-${sticker.id}`}
      className="group isolate transform-gpu overflow-hidden rounded-[1.5rem] bg-white shadow-[0_10px_30px_-22px_rgba(17,27,33,0.6)] ring-1 ring-[#111B21]/8"
    >
      <div className="relative aspect-square overflow-hidden bg-[#111B21]">
        {posterBroken ? (
          <CoverFallback className="h-full" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={poster}
            alt=""
            loading="lazy"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover"
            onError={() =>
              posterViaProxy ? setPosterBroken(true) : window.setTimeout(() => setPosterViaProxy(true), MEDIA_RETRY_MS)
            }
          />
        )}
        {showVideo ? (
          <video
            ref={videoRef}
            src={source}
            playsInline
            muted
            loop
            preload="none"
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-150 ${videoReady ? "opacity-100" : "opacity-0"}`}
            onLoadedData={() => setVideoReady(true)}
            onError={() => {
              setVideoReady(false)
              if (viaProxy) setBroken(true)
              else window.setTimeout(() => setViaProxy(true), MEDIA_RETRY_MS)
            }}
          />
        ) : null}

        <button
          type="button"
          onClick={toggleSound}
          disabled={broken || !showVideo}
          aria-label={sound ? `Tirar o som de ${title}` : `Ouvir ${title}`}
          aria-pressed={sound}
          className="absolute inset-0 flex flex-col justify-between p-2.5 text-left outline-none focus-visible:ring-4 focus-visible:ring-[#25D366] focus-visible:ring-inset"
        >
          <span
            className={`inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
              sound ? "bg-[#25D366] text-[#111B21]" : "bg-black/60 text-white"
            }`}
          >
            <AnimatedIcon key={String(sound)} icon={sound ? VolumeOnIcon : VolumeOffIcon} size={16} autoplay />
            {formatClock(sticker.duration)}
            {sticker.isPrivate ? <span>· Privada</span> : null}
            {sticker.isHidden ? <span>· Fora do ar (denúncia)</span> : null}
          </span>
          <span className="-mx-2.5 -mb-2.5 truncate bg-gradient-to-t from-black/70 to-transparent px-3 pt-8 pb-2.5 text-[13px] font-semibold text-white">
            {title}
          </span>
        </button>
        {reportable ? <ReportButton stickerId={sticker.id} title={title} poster={poster} /> : null}
      </div>

      <div className={`grid ${sticker.isPrivate ? "grid-cols-2" : "grid-cols-3"} border-t border-[#111B21]/8`}>
        {botHref ? (
          <a
            href={botHref}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="send-sticker"
            aria-label={`Receber ${title} com som no WhatsApp`}
            title="Receber no WhatsApp"
            className={`group/send ${actionClass}`}
            onClick={request.onClick}
          >
            <WhatsappIcon className={sendIconClass} />
          </a>
        ) : (
          <SendDialog sticker={sticker} title={title} poster={poster} />
        )}
        {sticker.isPrivate ? null : (
          <button type="button" onClick={shareLink} aria-label={`Compartilhar o link de ${title}`} title="Compartilhar link" className={actionClass}>
            <AnimatedIcon icon={LinkIcon} />
          </button>
        )}
        {packAction ? packAction(actionClass) : <SaveToPackIcon stickerId={sticker.id} title={title} className={actionClass} />}
      </div>
      {footer}
      {botHref ? request.sheet : null}
    </article>
  )
}

/**
 * Sem o bot (não configurado ou fora do ar), o ícone abre as outras formas de mandar (criar no WhatsApp, vídeo, arquivo).
 * `className` e `children` trocam o visual do botão (no modo Assistir ele é redondo e tem legenda).
 */
export function SendDialog({
  sticker,
  title,
  poster,
  className = actionClass,
  description = "Como você quer mandar no WhatsApp?",
  children,
  onUse,
}: {
  sticker: Sticker
  title: string
  poster: string
  className?: string
  /** Texto embaixo do título da folha. */
  description?: string
  children?: ReactNode
  onUse?: ComponentProps<typeof WhatsappSendButton>["onUse"]
}) {
  const [open, setOpen] = useState(false)
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={setOpen}
      title={title}
      description={description}
      media={
        // eslint-disable-next-line @next/next/no-img-element
        <img src={poster} alt="" className="size-14 shrink-0 rounded-2xl bg-[#111B21] object-cover" />
      }
      trigger={
        <button
          type="button"
          data-testid="send-sticker"
          aria-label={`Mandar ${title} no WhatsApp`}
          title="Mandar no WhatsApp"
          className={`group/send ${className}`}
        >
          {children ?? <WhatsappIcon className={sendIconClass} />}
        </button>
      }
    >
      <WhatsappSendButton
        remoteUrl={mediaPath(sticker.whatsappUrl)}
        downloadHref={mediaPath(sticker.whatsappUrl, true)}
        downloadName={`figurinha-com-audio-${sticker.id}-whatsapp.mp4`}
        sealed={
          sticker.sealedUrl
            ? { remoteUrl: mediaPath(sticker.sealedUrl), downloadHref: mediaPath(sticker.sealedUrl, true) }
            : null
        }
        stickerId={sticker.id}
        onUse={onUse}
      />
      {sticker.duration > 5 ? (
        <p className="-mt-2 text-center text-xs text-[#111B21]/55">
          No WhatsApp vão os 5 segundos iniciais, vídeo e som juntos.
        </p>
      ) : null}
    </ResponsiveSheet>
  )
}

/**
 * Prévia automática só onde aguenta: vários vídeos tocando juntos travam celular fraco e gastam dados.
 * Sem a prévia, a capa fica parada e o vídeo toca ao tocar no card.
 */
export function canAutoplayPreviews() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false
  const nav = navigator as Navigator & {
    deviceMemory?: number
    connection?: { saveData?: boolean; effectiveType?: string }
  }
  if (nav.connection?.saveData) return false
  if (nav.connection?.effectiveType && /(^|-)2g$|^3g$/.test(nav.connection.effectiveType)) return false
  if (nav.deviceMemory !== undefined && nav.deviceMemory <= 4) return false
  if (nav.hardwareConcurrency && nav.hardwareConcurrency <= 4) return false
  return true
}

const sendIconClass =
  "size-[22px] text-[#1DAA61] transition-transform duration-200 group-hover/send:scale-110 group-active/send:scale-95"

const actionClass =
  "grid h-12 touch-manipulation place-items-center text-[#111B21]/75 outline-none transition-colors hover:bg-[#111B21]/5 hover:text-[#111B21] focus-visible:bg-[#111B21]/5"
