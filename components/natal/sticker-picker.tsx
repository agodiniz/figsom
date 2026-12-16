"use client"

import { Lock, Pause, Play } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { toast } from "sonner"
import { CardStickerEditor } from "@/components/editor/video-editor"
import { MIN_STICKERS } from "@/lib/card-rules"
import { mediaSrc, thumbSrc } from "@/lib/media-url"
import { cn } from "@/lib/utils"

/** `claim` é o segredo de uma figurinha criada antes da conta. */
export type Picked = { id: string; title: string | null; thumbnailUrl: string; videoUrl: string; claim?: string }
type Tab = "criar" | "acervo" | "minhas"

const TABS: { id: Tab; label: string }[] = [
  { id: "criar", label: "Criar" },
  { id: "minhas", label: "Criadas" },
  { id: "acervo", label: "Acervo" },
]

/** Passo das figurinhas: criar, acervo de Natal ou as figurinhas da pessoa. */
export function StickerPicker({
  cardId,
  max,
  picked,
  mine,
  onToggle,
  onCreated,
}: {
  cardId: string | null
  max: number
  picked: Picked[]
  /** Criadas neste cartão: sem conta, o servidor ainda não as lista em "Criadas". */
  mine: Picked[]
  onToggle: (sticker: Picked) => void
  onCreated: (sticker: Picked) => void
}) {
  const [tab, setTab] = useState<Tab>("criar")
  // Aviso depois de criar; some ao sair do passo, junto com o componente.
  const [created, setCreated] = useState(false)
  const [list, setList] = useState<{ source: Tab; stickers: Picked[] } | null>(null)

  useEffect(() => {
    if (tab === "criar") return
    let stale = false
    fetch(`/api/cartao/figurinhas?de=${tab}`)
      .then((response) => response.json())
      .then((data: { stickers?: Picked[] }) => !stale && setList({ source: tab, stickers: data.stickers ?? [] }))
      .catch(() => !stale && setList({ source: tab, stickers: [] }))
    return () => {
      stale = true
    }
  }, [tab])

  const chosen = new Set(picked.map((sticker) => sticker.id))
  const videoRef = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState<string | null>(null)

  function play(sticker: Picked) {
    if (playing === sticker.id) return setPlaying(null)
    // O <video> da figurinha precisa existir ainda dentro do toque: o iPhone só libera o som assim.
    flushSync(() => setPlaying(sticker.id))
    void videoRef.current?.play().catch((error: unknown) => {
      // Trocar de figurinha interrompe a anterior: isso não é falha.
      if (error instanceof DOMException && error.name === "AbortError") return
      setPlaying(null)
      toast.error("Não deu pra tocar essa figurinha.")
    })
  }

  const loaded = list?.source === tab ? list.stickers : null
  const stickers =
    loaded && tab === "minhas" ? [...mine, ...loaded.filter((item) => !mine.some((own) => own.id === item.id))] : loaded

  return (
    <div className="grid gap-4">
      {picked.length > 0 ? (
        <ul className="flex gap-2 overflow-x-auto p-1" aria-label="No cartão">
          {picked.map((sticker, index) => (
            <li key={sticker.id} className="shrink-0">
              <button
                type="button"
                onClick={() => onToggle(sticker)}
                aria-label={`Tirar a figurinha ${index + 1}`}
                className="relative block size-16 overflow-hidden rounded-xl ring-2 ring-[#25D366]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={thumbSrc(sticker.thumbnailUrl, 256)} alt="" className="size-full object-cover" />
                <span className="absolute top-0 left-0 rounded-br-lg bg-[#103928] px-1.5 text-xs font-bold text-white">
                  {index + 1}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="text-sm text-[#111B21]/65">
        {picked.length} de {max} · mínimo {MIN_STICKERS}. Toque numa escolhida para tirar.
      </p>
      {created ? (
        <p role="status" className="flex items-center gap-3 rounded-2xl bg-[#E6FFDA] p-4 text-sm font-semibold text-[#103928]">
          <Lock className="size-4 shrink-0" aria-hidden="true" />
          Figurinha adicionada ao seu cartão. É privada: não aparece no feed.
        </p>
      ) : null}
      <div role="tablist" className="grid grid-cols-3 gap-1 rounded-full bg-[#111B21]/8 p-1">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => {
              setPlaying(null)
              setTab(item.id)
            }}
            className={cn("h-11 rounded-full text-sm font-bold", tab === item.id && "bg-white shadow")}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "criar" ? (
        picked.length >= max ? (
          <p className="rounded-2xl bg-white p-4 text-sm">O cartão está cheio. Tire uma para criar outra.</p>
        ) : (
          <CardStickerEditor
            card={{
              id: cardId,
              onSticker: (sticker) => {
                setCreated(true)
                onCreated(sticker)
              },
            }}
          />
        )
      ) : !stickers ? (
        <div className="h-48 animate-pulse rounded-2xl bg-[#111B21]/8" />
      ) : stickers.length === 0 ? (
        <p className="rounded-2xl bg-white p-4 text-sm">
          {tab === "minhas" ? "Você ainda não criou nenhuma figurinha." : "Nada por aqui ainda."}
        </p>
      ) : (
        <ul className="grid grid-cols-3 gap-2">
          {stickers.map((sticker) => (
            <li key={sticker.id} className="relative">
              <button
                type="button"
                aria-pressed={chosen.has(sticker.id)}
                aria-label={sticker.title ?? "Figurinha"}
                disabled={!chosen.has(sticker.id) && picked.length >= max}
                onClick={() => onToggle(sticker)}
                className={cn(
                  "block aspect-square w-full overflow-hidden rounded-2xl bg-[#111B21]/8 disabled:opacity-40",
                  chosen.has(sticker.id) && "ring-4 ring-[#25D366]",
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={thumbSrc(sticker.thumbnailUrl, 256)} alt="" loading="lazy" className="size-full object-cover" />
              </button>
              {playing === sticker.id ? (
                <video
                  ref={videoRef}
                  src={mediaSrc(sticker.videoUrl)}
                  poster={thumbSrc(sticker.thumbnailUrl, 256)}
                  playsInline
                  onEnded={() => setPlaying(null)}
                  className="pointer-events-none absolute inset-0 size-full rounded-2xl object-cover"
                />
              ) : null}
              <button
                type="button"
                onClick={() => play(sticker)}
                aria-label={`${playing === sticker.id ? "Parar" : "Ouvir"} ${sticker.title ?? "figurinha"}`}
                className="absolute right-1.5 bottom-1.5 grid size-10 place-items-center rounded-full bg-[#103928]/85 text-white shadow"
              >
                {playing === sticker.id ? (
                  <Pause className="size-4 fill-current" aria-hidden="true" />
                ) : (
                  <Play className="ml-0.5 size-4 fill-current" aria-hidden="true" />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
