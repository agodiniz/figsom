"use client"

import { Lock } from "lucide-react"
import { useEffect, useState } from "react"
import { CardStickerEditor } from "@/components/editor/video-editor"
import { MIN_STICKERS } from "@/lib/card-rules"
import { thumbSrc } from "@/lib/media-url"
import { cn } from "@/lib/utils"

export type Picked = { id: string; title: string | null; thumbnailUrl: string; videoUrl: string }
type Tab = "criar" | "acervo" | "minhas"

const TABS: { id: Tab; label: string }[] = [
  { id: "criar", label: "Criar" },
  { id: "acervo", label: "Acervo" },
  { id: "minhas", label: "Minhas" },
]

/** Passo 1: criar (só com o cartão comprado), acervo de Natal ou as figurinhas da pessoa. */
export function StickerPicker({
  cardId,
  paid,
  max,
  picked,
  onToggle,
  onCreated,
  onUnlock,
}: {
  cardId: string | null
  paid: boolean
  max: number
  picked: Picked[]
  onToggle: (sticker: Picked) => void
  /** Figurinha criada no cartão: o servidor já a guardou nele. */
  onCreated: () => void
  onUnlock: () => void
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
            onClick={() => setTab(item.id)}
            className={cn("h-11 rounded-full text-sm font-bold", tab === item.id && "bg-white shadow")}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "criar" ? (
        paid && cardId ? (
          picked.length >= max ? (
            <p className="rounded-2xl bg-white p-4 text-sm">O cartão está cheio. Tire uma para criar outra.</p>
          ) : (
            <CardStickerEditor
              card={{
                id: cardId,
                onSticker: () => {
                  setCreated(true)
                  onCreated()
                },
              }}
            />
          )
        ) : (
          <div className="grid justify-items-center gap-3 rounded-[1.75rem] bg-white p-6 text-center">
            <Lock className="size-8 text-[#008069]" aria-hidden="true" />
            <p className="font-extrabold">Figurinhas dos vídeos de vocês</p>
            <p className="text-sm text-[#111B21]/65">
              Cole o link de um Reels ou TikTok, ou suba um vídeo da galeria. Liberado para quem compra o cartão.
            </p>
            <button type="button" onClick={onUnlock} className="h-12 w-full rounded-full bg-[#25D366] font-extrabold">
              Liberar no cartão
            </button>
          </div>
        )
      ) : list?.source !== tab ? (
        <div className="h-48 animate-pulse rounded-2xl bg-[#111B21]/8" />
      ) : list.stickers.length === 0 ? (
        <p className="rounded-2xl bg-white p-4 text-sm">Nada por aqui ainda.</p>
      ) : (
        <ul className="grid grid-cols-3 gap-2">
          {list.stickers.map((sticker) => (
            <li key={sticker.id}>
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
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
