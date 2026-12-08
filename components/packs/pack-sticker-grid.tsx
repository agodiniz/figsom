"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"
import { peekExtraButton, StickerWall, tileHoverButton, WallHint } from "@/components/feed/sticker-wall"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { BookmarkMinusIcon } from "@/components/icons/bookmark-minus"
import { Spinner } from "@/components/icons/spinner"
import type { Sticker } from "@/lib/types"

/**
 * Figurinhas do pacote no mesmo jeito do feed (StickerWall). Tirar do pacote: na prévia do toque longo e, com
 * mouse, no botão que aparece sobre a capa. "Salvar" no modo Assistir também tira (desmarcando o pacote).
 */
export function PackStickerGrid({ packId, stickers }: { packId: string; stickers: Sticker[] }) {
  const router = useRouter()
  const [removing, setRemoving] = useState<string | null>(null)

  async function remove(sticker: Sticker, done?: () => void) {
    setRemoving(sticker.id)
    try {
      const response = await fetch(`/api/packs/${packId}/stickers`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stickerId: sticker.id }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error || "Não deu para tirar do pacote.")
      done?.()
      toast.success(`${sticker.title || "Figurinha"} saiu do pacote.`)
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não deu para tirar do pacote.")
    } finally {
      setRemoving(null)
    }
  }

  return (
    <div className="mt-8">
      <StickerWall
        surface="pacote"
        stickers={stickers}
        testId="pack-grid"
        tileExtra={(sticker) => (
          <button
            type="button"
            onClick={() => void remove(sticker)}
            disabled={removing !== null}
            aria-label={`Tirar ${sticker.title || "Figurinha"} do pacote`}
            title="Tirar do pacote"
            className={`${tileHoverButton} top-2 left-2`}
          >
            {removing === sticker.id ? <Spinner size={16} /> : <AnimatedIcon icon={BookmarkMinusIcon} size={16} />}
          </button>
        )}
        peekExtra={(sticker, close) => (
          <button
            type="button"
            onClick={() => void remove(sticker, close)}
            disabled={removing !== null}
            className={`${peekExtraButton} text-[#C2410C] hover:bg-[#C2410C]/8 focus-visible:ring-4 focus-visible:ring-[#C2410C]/30`}
          >
            {removing === sticker.id ? <Spinner size={18} /> : <AnimatedIcon icon={BookmarkMinusIcon} size={18} />}
            Tirar do pacote
          </button>
        )}
      />
      <WallHint
        touch="Toque para assistir. Segure para ver as ações e tirar do pacote."
        mouse="Clique para assistir. Passe o mouse para tirar do pacote."
      />
    </div>
  )
}
