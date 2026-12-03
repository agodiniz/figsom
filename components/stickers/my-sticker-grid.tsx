"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"
import { StickerCard } from "@/components/gallery/sticker-card"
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

/** Figurinhas do usuário, com filtro e o botão que troca entre pública e privada. */
export function MyStickerGrid({ stickers }: { stickers: Sticker[] }) {
  const router = useRouter()
  const [filter, setFilter] = useState<Filter>("todas")
  const [busy, setBusy] = useState<string | null>(null)
  const selected = FILTERS.find((option) => option.value === filter) ?? FILTERS[0]
  const visible = stickers.filter(selected.match)

  async function change(sticker: Sticker, isPrivate: boolean, undoable: boolean) {
    setBusy(sticker.id)
    try {
      await patchVisibility(sticker.id, isPrivate)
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
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {visible.map((sticker) => {
            const label = sticker.isPrivate ? "Tornar pública" : "Tornar privada"
            return (
              <li key={sticker.id}>
                <StickerCard
                  reportable={false}
                  sticker={sticker}
                  footer={
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void change(sticker, !sticker.isPrivate, true)}
                      aria-label={`${label}: ${sticker.title || "Figurinha"}`}
                      className="flex h-11 w-full touch-manipulation items-center justify-center gap-2 border-t border-[#111B21]/8 text-sm font-semibold text-[#008069] outline-none transition-colors hover:bg-[#111B21]/5 focus-visible:bg-[#111B21]/5 disabled:opacity-60"
                    >
                      {busy === sticker.id ? (
                        <Spinner size={16} />
                      ) : (
                        <AnimatedIcon icon={sticker.isPrivate ? EyeIcon : EyeOffIcon} size={16} />
                      )}
                      {label}
                    </button>
                  }
                />
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
