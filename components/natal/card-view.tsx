"use client"

import { Volume2 } from "lucide-react"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { EnvelopeArt } from "@/components/natal/envelope"
import { track } from "@/lib/analytics"
import { cardRequestText, type Envelope } from "@/lib/card-rules"
import { mediaSrc, thumbSrc } from "@/lib/media-url"
import { cn } from "@/lib/utils"

export type ViewCard = {
  id: string
  code: string
  recipient: string
  sender: string
  message: string
  envelope: Envelope
  stickers: { id: string; title: string | null; thumbnailUrl: string; videoUrl: string }[]
}

const BUTTON = "flex h-14 w-full items-center justify-center gap-2 rounded-full bg-[#25D366] text-base font-extrabold text-[#103928]"

/** O cartão como quem recebe vê: envelope, dedicatória com as figurinhas e o presente. `preview` não tem link nem bot. */
export function CardView({ card, botNumber, preview = false }: { card: ViewCard; botNumber: string | null; preview?: boolean }) {
  const [step, setStep] = useState<"closed" | "open" | "gift">("closed")
  const [playing, setPlaying] = useState<string | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    if (!preview) track("cartao_aberto", { cartao_id: card.id })
  }, [card.id, preview])

  /** Precisa nascer de um toque: é ele que libera o som no celular. */
  function play(id: string) {
    const video = videoRef.current
    const sticker = card.stickers.find((item) => item.id === id)
    if (!video || !sticker) return
    video.src = mediaSrc(sticker.videoUrl)
    video.muted = false
    setPlaying(id)
    void video.play().catch(() => setPlaying(null))
  }

  const count = card.stickers.length
  const href = botNumber ? `https://wa.me/${botNumber}?text=${encodeURIComponent(cardRequestText(card.code))}` : null

  return (
    <div className="relative min-h-full bg-[#103928] px-5 py-8 text-[#FCF5EB]">
      {preview ? (
        <p className="sticky top-0 z-10 -mx-5 -mt-8 mb-6 bg-[#F2B84B] py-2 text-center text-sm font-extrabold text-[#103928]">
          Prévia
        </p>
      ) : null}
      <div className="mx-auto flex max-w-md flex-col gap-6">
        {step === "closed" ? (
          <>
            <div className="pt-6 text-center">
              <p className="text-xs font-extrabold tracking-widest text-[#F2B84B] uppercase">Um cartão de Natal para</p>
              <h1 className="mt-2 text-5xl font-extrabold break-words">{card.recipient || "…"}</h1>
              <p className="mt-2 text-lg opacity-80">de {card.sender || "…"}</p>
            </div>
            <EnvelopeArt envelope={card.envelope} label={`Para ${card.recipient || "…"}, de ${card.sender || "…"}`} />
            <button
              type="button"
              className={BUTTON}
              onClick={() => {
                setStep("open")
                const first = card.stickers[0]
                if (first) play(first.id)
              }}
            >
              Abrir cartão
            </button>
            <p className="text-center text-sm opacity-70">Ligue o som. O toque também libera o áudio.</p>
          </>
        ) : null}

        {step === "open" ? (
          <>
            <div className="rounded-3xl bg-[#FFFDF8] p-6 text-[#111B21]">
              <p className="text-xs font-extrabold tracking-widest text-[#C62F27] uppercase">Para {card.recipient}</p>
              <p className="mt-3 text-lg leading-relaxed whitespace-pre-line break-words">{card.message}</p>
              <p className="mt-3 font-extrabold">— {card.sender}</p>
            </div>
          </>
        ) : null}

        {/* Um só <video>, sempre montado: trocar o src dele não perde a permissão de tocar com som. */}
        <ul className={cn("grid grid-cols-2 gap-3", step !== "open" && "hidden")}>
          {card.stickers.map((sticker) => (
            <li key={sticker.id}>
              <button
                type="button"
                onClick={() => play(sticker.id)}
                aria-label={`Ouvir ${sticker.title ?? "figurinha"}`}
                className={cn(
                  "relative block aspect-square w-full overflow-hidden rounded-2xl bg-[#F2ECE0]",
                  playing === sticker.id && "ring-4 ring-[#25D366]",
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={thumbSrc(sticker.thumbnailUrl, 384)} alt="" className="size-full object-cover" />
                <span className="absolute right-2 bottom-2 grid size-9 place-items-center rounded-full bg-[#25D366] text-[#103928]">
                  <Volume2 size={18} aria-hidden="true" />
                </span>
              </button>
            </li>
          ))}
        </ul>
        <video ref={videoRef} playsInline onEnded={() => setPlaying(null)} className="hidden" />

        {step === "open" ? (
          <button
            type="button"
            className={BUTTON}
            onClick={() => {
              videoRef.current?.pause()
              setStep("gift")
            }}
          >
            Ver meu presente
          </button>
        ) : null}

        {step === "gift" ? (
          <>
            <div className="pt-10 text-center">
              <p className="text-xs font-extrabold tracking-widest text-[#F2B84B] uppercase">Presente</p>
              <h2 className="mt-3 text-3xl font-extrabold">
                {card.sender} te deu {count} figurinhas para usar no WhatsApp.
              </h2>
              <p className="mt-3 opacity-80">Elas chegam com o som original, prontas para mandar em qualquer conversa.</p>
            </div>
            {preview || !href ? (
              <button type="button" className={cn(BUTTON, "opacity-50")} disabled>
                Pegar meu presente no WhatsApp
              </button>
            ) : (
              <a
                href={href}
                target="_blank"
                rel="noreferrer"
                className={BUTTON}
                onClick={() => track("cartao_presente_clicado", { cartao_id: card.id })}
              >
                Pegar meu presente no WhatsApp
              </a>
            )}
            {preview ? null : (
              <Link href="/natal" className="text-center text-sm font-bold underline underline-offset-4">
                Gostou? Faça um cartão para alguém.
              </Link>
            )}
          </>
        ) : null}
      </div>
    </div>
  )
}
