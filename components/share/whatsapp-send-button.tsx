"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { ArrowUpRight, ChevronRight, Download, MessageCircle, Send, Sticker } from "lucide-react"
import { cn } from "@/lib/utils"
import { isIOSDevice } from "@/lib/export-plan"
import {
  downloadLocalFile,
  galleryStickerUrl,
  openWhatsappChat,
  shareWhatsappFile,
  SOUND_STICKER_NOTE,
  SOUND_STICKER_STEPS,
  WHATSAPP_SHARE_FILENAME,
  whatsappFile,
} from "@/lib/whatsapp-share"
import { soundStickerChatHref } from "@/lib/whatsapp-bot"

const VIDEO_HINT = "Baixamos o vídeo. No WhatsApp, toque no clipe e anexe o arquivo."

export function WhatsappSendButton({
  file = null,
  remoteUrl = null,
  downloadHref,
  stickerId = null,
  variant = "buttons",
  downloadName = WHATSAPP_SHARE_FILENAME,
}: {
  file?: File | null
  remoteUrl?: string | null
  downloadHref: string
  stickerId?: string | null
  /** "sheet": lista de opções com ícone e uma linha de explicação, para a folha da galeria. */
  variant?: "buttons" | "sheet"
  downloadName?: string
}) {
  const prepared = useRef<File | null>(file)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [guide, setGuide] = useState(false)
  const [hint, setHint] = useState<string | null>(null)

  useEffect(() => {
    if (file) prepared.current = file
  }, [file])

  useEffect(() => {
    if (file || !remoteUrl) return
    const node = buttonRef.current
    if (!node) return
    let stop = false
    const load = () => {
      void fetch(remoteUrl)
        .then((response) => (response.ok ? response.blob() : null))
        .then((blob) => {
          if (!blob || stop) return
          prepared.current = whatsappFile(blob)
        })
        .catch(() => undefined)
    }
    if (typeof IntersectionObserver === "undefined") {
      load()
      return () => {
        stop = true
      }
    }
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      observer.disconnect()
      load()
    })
    observer.observe(node)
    return () => {
      stop = true
      observer.disconnect()
    }
  }, [file, remoteUrl])

  function readyFile() {
    return file ?? prepared.current
  }

  function galleryUrl() {
    return stickerId ? galleryStickerUrl(stickerId) : null
  }

  function saveCopy() {
    downloadLocalFile(downloadHref, WHATSAPP_SHARE_FILENAME)
    setGuide(true)
  }

  function onCreate() {
    const ready = readyFile()
    if (isIOSDevice() && ready) {
      const opened = shareWhatsappFile(ready, {
        onSuccess: () => setGuide(true),
        onFail: saveCopy,
      })
      if (opened) return
    }
    saveCopy()
  }

  function fallbackVideo() {
    downloadLocalFile(downloadHref, WHATSAPP_SHARE_FILENAME)
    openWhatsappChat(galleryUrl())
    setHint(VIDEO_HINT)
  }

  function onSendVideo() {
    const ready = readyFile()
    if (ready && shareWhatsappFile(ready, { onFail: fallbackVideo })) {
      setHint(null)
      return
    }
    fallbackVideo()
  }

  const botHref = stickerId ? soundStickerChatHref(stickerId) : null

  if (variant === "sheet") {
    return (
      <div className="grid gap-2">
        {botHref ? (
          <a
            href={botHref}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="receive-sound-sticker"
            className={optionClass(true)}
          >
            <OptionContent
              icon={<MessageCircle />}
              title="Receber com som"
              badge="Mais fácil"
              description="Nosso número te manda a figurinha pronta. É só salvar."
              trailing={<ArrowUpRight />}
            />
          </a>
        ) : null}
        <button
          ref={buttonRef}
          type="button"
          data-testid="create-sound-sticker"
          onClick={onCreate}
          className={optionClass(!botHref)}
        >
          <OptionContent
            icon={<Sticker />}
            title="Criar figurinha no WhatsApp"
            description="Salva o vídeo e mostra o passo a passo."
          />
        </button>
        {guide ? <SoundStickerSteps /> : null}
        <button type="button" data-testid="share-sticker" onClick={onSendVideo} className={optionClass(false)}>
          <OptionContent icon={<Send />} title="Enviar como vídeo" description="Manda o MP4 com som numa conversa." />
        </button>
        <a href={downloadHref} download={downloadName} className={optionClass(false)}>
          <OptionContent icon={<Download />} title="Baixar o arquivo" description="MP4 quadrado com som, até 5 segundos." />
        </a>
        {hint ? (
          <p data-testid="share-hint" className="px-1 text-sm font-medium text-[#111B21]">
            {hint}
          </p>
        ) : null}
      </div>
    )
  }

  return (
    <div className="grid gap-2">
      {botHref ? (
        <>
          <a
            href={botHref}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="receive-sound-sticker"
            className="inline-flex min-h-12 w-full touch-manipulation items-center justify-center rounded-full bg-[#25D366] px-4 py-3 text-center text-sm font-semibold leading-tight text-[#111B21]"
          >
            Receber com som no WhatsApp
            <ArrowUpRight className="ml-1.5 size-4 shrink-0" aria-hidden="true" />
          </a>
          <p className="text-sm leading-relaxed text-[#111B21]/70">
            Abre uma conversa com o nosso número. Envie a mensagem e a figurinha chega com som. Depois é só salvar nas
            favoritas.
          </p>
        </>
      ) : null}
      <button
        ref={buttonRef}
        type="button"
        data-testid="create-sound-sticker"
        aria-label="Criar figurinha com som no WhatsApp"
        onClick={onCreate}
        className={
          botHref
            ? "inline-flex min-h-12 w-full touch-manipulation items-center justify-center rounded-full border border-[#111B21] bg-white px-4 py-3 text-center text-sm font-semibold leading-tight text-[#111B21]"
            : "inline-flex min-h-12 w-full touch-manipulation items-center justify-center rounded-full bg-[#25D366] px-4 py-3 text-center text-sm font-semibold leading-tight text-[#111B21]"
        }
      >
        Criar figurinha com som no WhatsApp
        <Sticker className="ml-1.5 size-4 shrink-0" aria-hidden="true" />
      </button>
      {guide ? <SoundStickerSteps /> : null}
      <button
        type="button"
        data-testid="share-sticker"
        aria-label="Enviar como vídeo para o WhatsApp"
        onClick={onSendVideo}
        className="inline-flex h-12 w-full touch-manipulation items-center justify-center rounded-full border border-[#111B21] bg-white px-4 text-sm font-semibold text-[#111B21]"
      >
        Enviar como vídeo
        <Send className="ml-1.5 size-4 shrink-0" aria-hidden="true" />
      </button>
      <p className="text-sm leading-relaxed text-[#111B21]/70">
        O arquivo é um vídeo MP4 512×512 com som. A figurinha com som só é criada dentro do WhatsApp.
      </p>
      {hint ? (
        <p data-testid="share-hint" className="text-sm font-medium text-[#111B21]">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

function optionClass(primary: boolean) {
  return cn(
    "flex w-full touch-manipulation items-center gap-3 rounded-2xl border p-3 text-left transition-colors",
    primary
      ? "border-[#25D366]/50 bg-[#E6FFDA] hover:bg-[#d4f8c4]"
      : "border-[#111B21]/10 bg-white hover:bg-[#F7F3EC]",
  )
}

function OptionContent({
  icon,
  title,
  description,
  badge,
  trailing = <ChevronRight />,
}: {
  icon: ReactNode
  title: string
  description: string
  badge?: string
  trailing?: ReactNode
}) {
  return (
    <>
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#25D366] text-[#111B21] [&_svg]:size-5">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="font-semibold text-[#111B21]">{title}</span>
          {badge ? (
            <span className="rounded-full bg-[#103928] px-2 py-0.5 text-[10px] font-semibold text-white">{badge}</span>
          ) : null}
        </span>
        <span className="mt-0.5 block text-[13px] leading-snug text-[#111B21]/65">{description}</span>
      </span>
      <span className="shrink-0 text-[#111B21]/45 [&_svg]:size-5" aria-hidden="true">
        {trailing}
      </span>
    </>
  )
}

function SoundStickerSteps() {
  return (
    <section
      data-testid="sticker-steps"
      aria-label="Como criar a figurinha com som"
      className="grid gap-3 rounded-2xl border border-black/10 bg-white p-3"
    >
      <h3 className="text-sm font-semibold">Vídeo pronto neste aparelho</h3>
      <ol className="grid gap-2">
        {SOUND_STICKER_STEPS.map((step, index) => (
          <li key={step} className="flex items-start gap-2 text-sm leading-snug">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#25D366] text-xs font-semibold text-[#111B21]">
              {index + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <p className="rounded-xl bg-[#E6FFDA] px-3 py-2 text-sm leading-relaxed text-[#111B21]">{SOUND_STICKER_NOTE}</p>
      <a
        href="https://wa.me/"
        data-testid="open-whatsapp"
        className="inline-flex h-11 touch-manipulation items-center justify-center rounded-full border border-[#008069] text-sm font-semibold text-[#008069]"
        onClick={(event) => {
          if (typeof navigator === "undefined") return
          const mobile = isIOSDevice() || /Android/i.test(navigator.userAgent)
          if (!mobile) return
          event.preventDefault()
          window.location.assign("whatsapp://")
          window.setTimeout(() => {
            if (document.visibilityState === "visible") {
              window.open("https://wa.me/", "_blank", "noopener,noreferrer")
            }
          }, 800)
        }}
      >
        Abrir o WhatsApp
      </a>
    </section>
  )
}
