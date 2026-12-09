"use client"

import { useState } from "react"
import { mediaSrc } from "@/lib/media-url"

/** Foto do perfil, redonda. Sem foto (ou se ela não carrega), a inicial do @apelido no verde da marca. */
export function ProfileAvatar({
  handle,
  url,
  className = "size-10 text-base",
}: {
  handle: string
  url: string | null
  /** Tamanho e tamanho da letra. */
  className?: string
}) {
  const [broken, setBroken] = useState(false)
  if (url && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={mediaSrc(url)}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setBroken(true)}
        className={`${className} shrink-0 rounded-full bg-[#111B21]/10 object-cover`}
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      className={`${className} grid shrink-0 place-items-center rounded-full bg-[#103928] font-bold text-white uppercase`}
    >
      {handle[0]}
    </span>
  )
}

/** Capa 3:1. Sem capa, o fundo padrão do site, com o desenho de pontinhos. */
export function ProfileBanner({ url, className = "" }: { url: string | null; className?: string }) {
  const [broken, setBroken] = useState(false)
  return (
    <div className={`relative aspect-[3/1] w-full overflow-hidden bg-[#D7F5DD] ${className}`}>
      {url && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={mediaSrc(url)} alt="" decoding="async" onError={() => setBroken(true)} className="absolute inset-0 size-full object-cover" />
      ) : (
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(#00806926_1.5px,transparent_1.5px)] [background-size:16px_16px]"
        />
      )}
    </div>
  )
}
