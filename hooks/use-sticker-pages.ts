"use client"

import { useCallback, useRef, useState } from "react"
import type { GalleryResult, Sticker } from "@/lib/types"

/**
 * Lista do feed que cresce: a primeira página vem do servidor e `loadMore` busca a próxima em /api/stickers com o
 * mesmo filtro. Repetidas ficam de fora.
 */
export function useStickerPages({
  stickers: initial,
  nextCursor: initialCursor = null,
  search = null,
  category = null,
  tag = null,
  source = null,
}: {
  stickers: Sticker[]
  nextCursor?: string | null
  search?: string | null
  category?: string | null
  /** Hashtag do Explorar (lib/tags.ts). */
  tag?: string | null
  /** Outra lista em vez do feed: a aba "Seguindo", as figurinhas de um perfil ou as do perfil da casa. */
  source?: { following: true } | { handle: string } | { house: true } | null
}) {
  const sourceKey = source
    ? "handle" in source
      ? `perfil:${source.handle}`
      : "house" in source
        ? "casa"
        : "seguindo"
    : null
  const [stickers, setStickers] = useState(initial)
  const [cursor, setCursor] = useState(initialCursor)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const busy = useRef(false)

  const loadMore = useCallback(async () => {
    if (!cursor || busy.current) return
    busy.current = true
    setLoading(true)
    setFailed(false)
    try {
      const params = new URLSearchParams({ cursor })
      if (search) params.set("q", search)
      if (category) params.set("categoria", category)
      if (tag) params.set("tag", tag)
      if (sourceKey === "seguindo") params.set("seguindo", "1")
      else if (sourceKey === "casa") params.set("casa", "1")
      else if (sourceKey) params.set("perfil", sourceKey.slice("perfil:".length))
      const response = await fetch(`/api/stickers?${params.toString()}`)
      if (!response.ok) throw new Error(String(response.status))
      const page = (await response.json()) as GalleryResult
      if (page.error) throw new Error(page.error)
      setStickers((current) => {
        const seen = new Set(current.map((sticker) => sticker.id))
        return [...current, ...page.stickers.filter((sticker) => !seen.has(sticker.id))]
      })
      setCursor(page.nextCursor)
    } catch {
      setFailed(true)
    } finally {
      busy.current = false
      setLoading(false)
    }
  }, [cursor, search, category, tag, sourceKey])

  return { stickers, cursor, loading, failed, loadMore }
}
