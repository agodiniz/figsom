"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"
import { peekExtraButton, StickerWall, TileStats, tileHoverButton, WallHint } from "@/components/feed/sticker-wall"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { EyeIcon } from "@/components/icons/eye"
import { EyeOffIcon } from "@/components/icons/eye-off"
import { Spinner } from "@/components/icons/spinner"
import type { Sticker } from "@/lib/types"

type Filter = "todas" | "publicas" | "privadas"

const FILTERS: { value: Filter; label: string; empty: string; match: (sticker: Sticker) => boolean }[] = [
  { value: "todas", label: "Todas", empty: "", match: () => true },
  { value: "publicas", label: "Públicas", empty: "Nenhuma figurinha pública.", match: (sticker) => !sticker.isPrivate },
  { value: "privadas", label: "Privadas", empty: "Nenhuma figurinha privada.", match: (sticker) => sticker.isPrivate },
]

async function patchVisibility(id: string, isPrivate: boolean) {
  const response = await fetch(`/api/stickers/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ visibility: isPrivate ? "privada" : "publica" }),
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.error || "Não deu para mudar a figurinha.")
}

/**
 * Figurinhas do usuário no mesmo jeito do feed (StickerWall): tocar assiste, com reações e comentários; a capa mostra
 * se é privada ou saiu do ar e quantas reações e comentários tem. Trocar entre pública e privada: na prévia do toque
 * longo e, com mouse, no botão que aparece sobre a capa.
 */
export function MyStickerGrid({ stickers }: { stickers: Sticker[] }) {
  const router = useRouter()
  const [filter, setFilter] = useState<Filter>("todas")
  const [busy, setBusy] = useState<string | null>(null)
  const selected = FILTERS.find((option) => option.value === filter) ?? FILTERS[0]
  const visible = stickers.filter(selected.match)

  async function change(sticker: Sticker, isPrivate: boolean, undoable: boolean, done?: () => void) {
    setBusy(sticker.id)
    try {
      await patchVisibility(sticker.id, isPrivate)
      done?.()
      router.refresh()
      toast.success(
        isPrivate ? "Agora é privada. Saiu do feed." : "Agora é pública. Está no feed.",
        undoable
          ? { action: { label: "Desfazer", onClick: () => void change(sticker, !isPrivate, false) } }
          : undefined,
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não deu para mudar a figurinha.")
    } finally {
      setBusy(null)
    }
  }

  const label = (sticker: Sticker) => (sticker.isPrivate ? "Tornar pública" : "Tornar privada")

  return (
    <>
      <div role="group" aria-label="Filtrar figurinhas" className="mt-6 flex flex-wrap gap-2">
        {FILTERS.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={filter === option.value}
            onClick={() => setFilter(option.value)}
            className={`min-h-10 touch-manipulation rounded-full border px-3.5 text-sm font-medium transition-colors ${
              filter === option.value
                ? "border-[#25D366]/50 bg-[#E6FFDA] text-[#103928]"
                : "border-[#111B21]/15 bg-white text-[#111B21] hover:border-[#008069]/50"
            }`}
          >
            {option.label} <span className="tabular-nums opacity-60">{stickers.filter(option.match).length}</span>
          </button>
        ))}
      </div>
      {visible.length === 0 ? (
        <p className="mt-6 text-sm text-[#111B21]/65">{selected.empty}</p>
      ) : (
        <div className="mt-4">
          {/* key: trocar o filtro troca a lista do modo Assistir; recomeça a grade em vez de apontar para outra. */}
          <StickerWall
            surface="minhas"
            key={filter}
            stickers={visible}
            testId="my-stickers-grid"
            tileOverlay={(sticker) => <TileBadges sticker={sticker} />}
            tileExtra={(sticker) => (
              <button
                type="button"
                onClick={() => void change(sticker, !sticker.isPrivate, true)}
                disabled={busy !== null}
                aria-label={`${label(sticker)}: ${sticker.title || "Figurinha"}`}
                title={label(sticker)}
                className={`${tileHoverButton} top-2 right-2`}
              >
                {busy === sticker.id ? (
                  <Spinner size={16} />
                ) : (
                  <AnimatedIcon icon={sticker.isPrivate ? EyeIcon : EyeOffIcon} size={16} />
                )}
              </button>
            )}
            peekExtra={(sticker, close) => (
              <button
                type="button"
                onClick={() => void change(sticker, !sticker.isPrivate, true, close)}
                disabled={busy !== null}
                className={`${peekExtraButton} text-[#008069] hover:bg-[#008069]/8 focus-visible:ring-4 focus-visible:ring-[#25D366]/40`}
              >
                {busy === sticker.id ? (
                  <Spinner size={18} />
                ) : (
                  <AnimatedIcon icon={sticker.isPrivate ? EyeIcon : EyeOffIcon} size={18} />
                )}
                {label(sticker)}
              </button>
            )}
          />
          <WallHint
            touch="Toque para assistir. Segure para ver as ações e tornar pública ou privada."
            mouse="Clique para assistir. Passe o mouse para tornar pública ou privada."
          />
        </div>
      )}
    </>
  )
}

/** Sobre a capa: "Privada" ou "Fora do ar" no canto de cima e, embaixo à direita, reações e comentários. */
function TileBadges({ sticker }: { sticker: Sticker }) {
  const status = sticker.isHidden ? "Fora do ar" : sticker.isPrivate ? "Privada" : null
  return (
    <>
      {status ? (
        <span
          className={`absolute top-2 left-2 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
            sticker.isHidden ? "bg-[#C2410C] text-white" : "bg-black/60 text-white"
          }`}
        >
          {status}
        </span>
      ) : null}
      <TileStats sticker={sticker} />
    </>
  )
}
