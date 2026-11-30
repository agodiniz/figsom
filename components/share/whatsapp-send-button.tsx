"use client"

import { useEffect, useRef, useState } from "react"
import { ArrowUpRight, Send, Sticker } from "lucide-react"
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
}: {
  file?: File | null
  remoteUrl?: string | null
  downloadHref: string
  stickerId?: string | null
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
