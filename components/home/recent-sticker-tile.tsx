"use client"

import Link from "next/link"
import { useState } from "react"
import { CoverFallback } from "@/components/stickers/cover-fallback"
import { mediaSrc } from "@/lib/media-url"
import type { Sticker } from "@/lib/types"

/**
 * Capa de uma das últimas figurinhas da conta na home logada. A pública abre no feed; a privada, em "Minhas
 * figurinhas". A etiqueta diz como ela sai agora pelo bot: com saldo, sem selo; sem saldo, com o selo.
 */
export function RecentStickerTile({ sticker, sealed }: { sticker: Sticker; sealed: boolean }) {
  const [broken, setBroken] = useState(false)
  const href = sticker.isPrivate ? "/figurinhas" : `/feed/${encodeURIComponent(sticker.id)}`
  const label = sticker.title?.trim() || "Figurinha sem título"
  return (
    <Link
      href={href}
      data-testid="home-recent-sticker"
      className="relative block aspect-square overflow-hidden rounded-[1.5rem] bg-white ring-1 ring-[#111B21]/8 outline-none focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
    >
      {broken ? (
        <CoverFallback className="absolute inset-0" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={mediaSrc(sticker.thumbnailUrl)}
          alt={label}
          loading="lazy"
          onError={() => setBroken(true)}
          className="absolute inset-0 size-full object-cover"
        />
      )}
      <span className="absolute right-2 bottom-2 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-[#111B21]/75 ring-1 ring-[#111B21]/10">
        {sealed ? "selo" : "sem selo"}
      </span>
    </Link>
  )
}
