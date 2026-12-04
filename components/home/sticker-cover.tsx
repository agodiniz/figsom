"use client"

import { useState } from "react"
import { CoverFallback } from "@/components/stickers/cover-fallback"
import { mediaSrc } from "@/lib/media-url"
import { cn } from "@/lib/utils"

/** Capa de figurinha nos cartões da home. Se o arquivo não abrir, fica a capa genérica. */
export function StickerCover({ src, className, play = false }: { src: string; className?: string; play?: boolean }) {
  const [broken, setBroken] = useState(false)
  return (
    <span className={cn("relative block overflow-hidden bg-[#E9E4DA]", className)}>
      {broken ? (
        <CoverFallback className="absolute inset-0" logoClassName="size-8" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={mediaSrc(src)}
          alt=""
          loading="lazy"
          onError={() => setBroken(true)}
          className="absolute inset-0 size-full object-cover"
        />
      )}
      {play ? (
        <span className="absolute inset-0 grid place-items-center" aria-hidden="true">
          <span className="grid size-9 place-items-center rounded-full bg-[#103928]/75 text-white backdrop-blur-sm">
            <svg viewBox="0 0 24 24" className="ml-0.5 size-4" fill="currentColor">
              <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
            </svg>
          </span>
        </span>
      ) : null}
    </span>
  )
}
