"use client"

import { Volume2 } from "lucide-react"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { Snow, Sparkle, StringLights } from "@/components/natal/decor"
import { EnvelopeArt } from "@/components/natal/envelope"
import { track } from "@/lib/analytics"
import { cardRequestText, ENVELOPES, type Envelope } from "@/lib/card-rules"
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
const EYEBROW = "text-xs font-extrabold tracking-widest text-[#F2B84B] uppercase"
/** Quanto dura a abertura do envelope antes de o cartão aparecer sozinho. */
const OPENING_MS = 3200

type Step = "closed" | "opening" | "open" | "gift" | "unwrapped"

/** O cartão como quem recebe vê: envelope, abertura, dedicatória com as figurinhas e o presente. `preview` não tem link nem bot. */
export function CardView({ card, botNumber, preview = false }: { card: ViewCard; botNumber: string | null; preview?: boolean }) {
  const [step, setStep] = useState<Step>("closed")
  const [playing, setPlaying] = useState<string | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!preview) track("cartao_aberto", { cartao_id: card.id })
  }, [card.id, preview])

  // Cada tela começa do topo, mesmo que a anterior tenha sido rolada.
  useEffect(() => {
    rootRef.current?.scrollIntoView({ block: "start" })
  }, [step])

  useEffect(() => {
    if (step !== "opening") return
    const timer = window.setTimeout(() => setStep("open"), OPENING_MS)
    return () => window.clearTimeout(timer)
  }, [step])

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

  function open() {
    setStep("opening")
    const first = card.stickers[0]
    if (first) play(first.id)
  }

  const count = card.stickers.length
  const recipient = card.recipient || "…"
  const sender = card.sender || "…"
  const position = card.stickers.findIndex((item) => item.id === playing) + 1
  const href = botNumber ? `https://wa.me/${botNumber}?text=${encodeURIComponent(cardRequestText(card.code))}` : null
  const whatsapp = "Pegar meu presente no WhatsApp"

  return (
    <div ref={rootRef} className="relative flex min-h-full flex-col bg-[#103928] text-[#FCF5EB]">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 mx-auto max-w-[480px] bg-[url(/natal/neve.svg)] bg-cover bg-bottom"
      />
      <Snow flakes={14} bokeh={0} />
      <div className="sticky top-0 z-10">
        {preview ? <p className="h-9 bg-[#F2B84B] text-center text-sm leading-9 font-extrabold text-[#103928]">Prévia</p> : null}
        <StringLights className="top-full" />
      </div>

      <div className="relative mx-auto flex w-full max-w-[390px] flex-1 flex-col px-5 pt-11 pb-8 text-center">
        {step === "closed" ? (
          <>
            <p className={EYEBROW}>Um cartão de Natal para</p>
            <h1 className="mt-2 text-5xl font-extrabold break-words">{recipient}</h1>
            <p className="mt-1 text-lg opacity-80">de {sender}</p>
            <div className="relative mt-24">
              {card.stickers[0] ? (
                <span className="figsom-float absolute -top-16 right-9 size-26 rotate-10 overflow-hidden rounded-[22px] bg-[#F2ECE0] shadow-[0_0_8px_#25D366]">
                  <Thumb url={card.stickers[0].thumbnailUrl} />
                </span>
              ) : null}
              <EnvelopeArt envelope={card.envelope} label={`Para ${recipient}, de ${sender}`} className="text-left text-2xl" />
              <button
                type="button"
                onClick={open}
                aria-label="Abrir pelo lacre"
                className="figsom-ring absolute top-[60%] left-1/2 size-16 -translate-x-1/2 -translate-y-1/2 rounded-full"
              />
              <span
                aria-hidden="true"
                className="absolute -top-7 left-3.5 grid size-20 -rotate-10 place-content-center rounded-full border border-[#FCF5EB]/85 bg-[#103928]/90 text-[11px] leading-tight font-extrabold tracking-wider"
              >
                <span>POLO</span>
                <span>NORTE</span>
                <span>24 DEZ</span>
              </span>
            </div>
            <p className="mt-5 text-sm font-bold text-[#F2B84B]">Toque no lacre para abrir</p>
            <div className="mt-auto pt-9">
              <button type="button" className={BUTTON} onClick={open}>
                Abrir cartão
              </button>
              <p className="mt-4 text-sm opacity-70">Ligue o som. O toque também libera o áudio.</p>
            </div>
          </>
        ) : null}

        {step === "opening" ? (
          <button type="button" onClick={() => setStep("open")} className="flex flex-1 flex-col">
            <span className={EYEBROW}>Abrindo</span>
            <span className="mt-1 text-3xl font-extrabold break-words">O cartão de {sender}</span>
            <Opening envelope={card.envelope} recipient={recipient} />
            <span className="mt-auto pt-6 text-sm opacity-70">Toque em qualquer lugar para pular</span>
          </button>
        ) : null}

        {step === "open" ? (
          <>
            <div className="-mt-2 rounded-[2.2rem] bg-[#FFFDF8] p-4 pb-5 text-left text-[#111B21]">
              <Cover />
              <div className="px-2">
                <p className="mt-4 text-xs font-extrabold tracking-widest text-[#C62F27] uppercase">Para {recipient}</p>
                <p className="mt-2 text-[17px] leading-relaxed whitespace-pre-line break-words">{card.message}</p>
                <p className="mt-6 font-extrabold break-words">— {sender}</p>
              </div>
            </div>
            <h2 className="mt-4 text-xl font-extrabold">Nossas figurinhas</h2>
            <ul className="mt-3 grid grid-cols-3 gap-3">
              {card.stickers.map((sticker, index) => (
                <li key={sticker.id} className="figsom-pop" style={{ animationDelay: `${0.2 + index * 0.12}s` }}>
                  <StickerButton sticker={sticker} playing={playing === sticker.id} onPlay={play} className="w-full" />
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm opacity-70" aria-live="polite">
              {position ? `Tocando ${position} de ${count} · toque em outra para ouvir` : "Toque em uma figurinha para ouvir"}
            </p>
            <button
              type="button"
              className={cn(BUTTON, "mt-4")}
              onClick={() => {
                videoRef.current?.pause()
                setPlaying(null)
                setStep("gift")
              }}
            >
              Ver meu presente
            </button>
          </>
        ) : null}

        {step === "gift" ? (
          <>
            <p className={EYEBROW}>Presente</p>
            <h2 className="mt-2 text-4xl leading-tight font-extrabold break-words">
              {sender} te deu
              <br />
              {count} figurinhas
            </h2>
            <p className="mt-2 opacity-80">Para usar no WhatsApp, com o som original.</p>
            <button
              type="button"
              onClick={() => setStep("unwrapped")}
              aria-label="Abrir a caixa de presente"
              className="relative mx-auto mt-8 block w-65 max-w-full"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/natal/caixa.svg" alt="" width={260} height={290} className="figsom-shake w-full" />
              <span className="absolute -right-6 bottom-6 max-w-40 -rotate-8 rounded-[18px] bg-[#FFFDF8] px-5 py-2.5 text-[#111B21]">
                <span className="block truncate text-[11px] font-extrabold text-[#C62F27] uppercase">De {sender}</span>
                <span className="block truncate text-[17px] font-extrabold">para {recipient}</span>
              </span>
              <Sparkle className="-right-7 bottom-1 size-3 text-[#F2B84B]" />
            </button>
            <div className="mt-auto pt-8">
              <button type="button" className={BUTTON} onClick={() => setStep("unwrapped")}>
                Abrir presente
              </button>
              <p className="mt-4 text-sm opacity-70">Ou toque na caixa</p>
            </div>
          </>
        ) : null}

        {step === "unwrapped" ? (
          <>
            <p className={EYEBROW}>Presente aberto</p>
            <h2 className="mt-2 text-[2.125rem] leading-tight font-extrabold">
              {count} figurinhas suas,
              <br />
              com som
            </h2>
            <div className="relative mt-6 aspect-[350/304] w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/natal/caixa-aberta.svg" alt="" className="absolute top-[33.5%] left-[7%] w-[86%]" />
              {card.stickers.slice(0, 3).map((sticker, index) => (
                <StickerButton
                  key={sticker.id}
                  sticker={sticker}
                  playing={playing === sticker.id}
                  onPlay={play}
                  delay={index * 0.18}
                  className={cn(
                    "figsom-pop absolute w-[32%]",
                    ["top-[7%] left-[4%] -rotate-14", "top-0 left-[34%]", "top-[7%] left-[64%] rotate-14"][index],
                  )}
                />
              ))}
              <Sparkle className="top-[45%] left-[48%] size-3.5 text-[#F2B84B]" />
            </div>
            <p className="mt-4 opacity-80">Elas chegam com o som original, prontas para mandar em qualquer conversa.</p>
            <div className="mt-auto grid gap-3 pt-6">
              {preview || !href ? (
                <button
                  type="button"
                  className={BUTTON}
                  onClick={() => toast(preview ? "Na prévia o presente não é enviado." : "O WhatsApp está fora do ar. Tenta mais tarde.")}
                >
                  {whatsapp}
                </button>
              ) : (
                <a
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className={BUTTON}
                  onClick={() => track("cartao_presente_clicado", { cartao_id: card.id })}
                >
                  {whatsapp}
                </a>
              )}
              {preview ? (
                <span className="grid h-14 place-items-center rounded-full border border-[#FCF5EB]/60 font-extrabold">
                  Mandar um cartão de volta
                </span>
              ) : (
                <Link href="/natal" className="grid h-14 place-items-center rounded-full border border-[#FCF5EB]/60 font-extrabold">
                  Mandar um cartão de volta
                </Link>
              )}
            </div>
          </>
        ) : null}

        {/* Um só <video>, sempre montado: trocar o src dele não perde a permissão de tocar com som. */}
        <video ref={videoRef} playsInline onEnded={() => setPlaying(null)} className="hidden" />
      </div>
    </div>
  )
}

function Thumb({ url }: { url: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={thumbSrc(url, 384)} alt="" className="size-full object-cover" />
}

function StickerButton({
  sticker,
  playing,
  onPlay,
  className,
  delay,
}: {
  sticker: ViewCard["stickers"][number]
  playing: boolean
  onPlay: (id: string) => void
  className: string
  delay?: number
}) {
  return (
    <button
      type="button"
      onClick={() => onPlay(sticker.id)}
      aria-label={`Ouvir ${sticker.title ?? "figurinha"}`}
      aria-pressed={playing}
      style={delay === undefined ? undefined : { animationDelay: `${delay}s` }}
      className={cn(
        "relative block aspect-square overflow-hidden rounded-[22px] bg-[#F2ECE0]",
        playing && "shadow-[0_0_10px_#25D366] ring-3 ring-[#25D366]",
        className,
      )}
    >
      <Thumb url={sticker.thumbnailUrl} />
      <span className="absolute right-1.5 bottom-1.5 grid size-7 place-items-center rounded-full bg-[#25D366] text-[#103928]">
        <Volume2 size={16} aria-hidden="true" />
      </span>
    </button>
  )
}

function Cover() {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/natal/capa.svg" alt="" width={318} height={176} className="w-full" />
}

/** O envelope abrindo (pen.dev, "5b"): aba para cima, o cartão subindo e a frente por cima dele. Medidas em 350 × 510. */
function Opening({ envelope, recipient }: { envelope: Envelope; recipient: string }) {
  const { paper, flap } = ENVELOPES.find((item) => item.id === envelope) ?? ENVELOPES[0]!
  return (
    <span className="relative mt-8 block aspect-[350/510] w-full">
      <svg aria-hidden="true" viewBox="0 0 350 510" className="absolute inset-0 size-full">
        <path d="M0 292L175 142l175 150z" fill={flap} />
        <path d="M0 290h350v191q0 29-29 29H29Q0 510 0 481z" style={{ fill: `color-mix(in srgb, ${flap} 80%, black)` }} />
      </svg>
      <span className="absolute top-0 left-[4.5%] block h-4/5 w-[91%] overflow-hidden">
        <span className="block h-full rounded-[2.2rem] bg-[#FFFDF8] p-4 text-[#103928] motion-safe:animate-[figsom-card-rise_1.6s_ease-out_both]">
          <Cover />
          <span className="mt-4 block text-3xl leading-tight font-extrabold break-words">
            Feliz Natal,
            <br />
            {recipient}!
          </span>
        </span>
      </span>
      <svg aria-hidden="true" viewBox="0 0 350 510" className="absolute inset-0 size-full">
        <path d="M0 290l175 120 175-120v191q0 29-29 29H29Q0 510 0 481z" fill={paper} />
        <path d="M6 505l169-131 169 131q-9 5-23 5H29q-14 0-23-5z" style={{ fill: `color-mix(in srgb, ${paper} 95%, black)` }} />
      </svg>
      <Sparkle className="top-[6%] -left-1 size-4 text-[#F2B84B]" />
      <Sparkle className="top-[14%] -right-2 size-3 text-[#F2B84B]" />
      <Sparkle className="top-[45%] -left-2 size-3 text-[#F2B84B]" />
      <Sparkle className="top-[49%] -right-1 size-4 text-[#F2B84B]" />
    </span>
  )
}
