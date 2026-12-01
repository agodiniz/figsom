"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { BookmarkMinusIcon } from "@/components/icons/bookmark-minus"
import { Spinner } from "@/components/icons/spinner"
import { toast } from "sonner"
import { StickerCard } from "@/components/gallery/sticker-card"
import type { Sticker } from "@/lib/types"

/** Figurinhas do pacote, com o último ícone do card trocado por "tirar do pacote". */
export function PackStickerGrid({ packId, stickers }: { packId: string; stickers: Sticker[] }) {
  const router = useRouter()
  const [removing, setRemoving] = useState<string | null>(null)

  async function remove(sticker: Sticker) {
    setRemoving(sticker.id)
    try {
      const response = await fetch(`/api/packs/${packId}/stickers`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stickerId: sticker.id }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error || "Não deu para tirar do pacote.")
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não deu para tirar do pacote.")
    } finally {
      setRemoving(null)
    }
  }

  return (
    <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
      {stickers.map((sticker) => {
        const title = sticker.title || "Figurinha"
        return (
          <li key={sticker.id}>
            <StickerCard
              sticker={sticker}
              packAction={(className) => (
                <button
                  type="button"
                  onClick={() => remove(sticker)}
                  disabled={removing !== null}
                  aria-label={`Tirar ${title} do pacote`}
                  title="Tirar do pacote"
                  className={className}
                >
                  {removing === sticker.id ? (
                    <Spinner />
                  ) : (
                    <AnimatedIcon icon={BookmarkMinusIcon} />
                  )}
                </button>
              )}
            />
          </li>
        )
      })}
    </ul>
  )
}
