"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { StickerCard } from "@/components/gallery/sticker-card"
import type { GalleryResult, Sticker } from "@/lib/types"

/**
 * Grid da galeria com rolagem infinita: a primeira página vem do servidor; quando o fim do grid se
 * aproxima da tela, busca a próxima em /api/stickers com o mesmo filtro.
 */
export function GalleryGrid({
  stickers: initial,
  nextCursor: initialCursor = null,
  search = null,
  category = null,
}: {
  stickers: Sticker[]
  nextCursor?: string | null
  search?: string | null
  category?: string | null
}) {
  const [stickers, setStickers] = useState(initial)
  const [cursor, setCursor] = useState(initialCursor)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const sentinel = useRef<HTMLDivElement>(null)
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
  }, [cursor, search, category])

  useEffect(() => {
    const node = sentinel.current
    if (!node || !cursor || failed || typeof IntersectionObserver === "undefined") return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void loadMore()
      },
      { rootMargin: "800px 0px" },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [cursor, failed, loadMore])

  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
        {stickers.map((sticker) => (
          <li key={sticker.id}>
            <StickerCard sticker={sticker} />
          </li>
        ))}
      </ul>
      {cursor ? (
        <div ref={sentinel} className="mt-6 flex min-h-12 justify-center" aria-live="polite">
          {failed ? (
            <button
              type="button"
              onClick={() => void loadMore()}
              className="h-11 rounded-full border border-[#111B21]/15 bg-white px-4 text-sm font-medium hover:border-[#008069]/50"
            >
              Não carregou. Tentar de novo
            </button>
          ) : loading ? (
            <p className="text-sm text-[#111B21]/55">Carregando mais figurinhas…</p>
          ) : null}
        </div>
      ) : null}
    </>
  )
}
