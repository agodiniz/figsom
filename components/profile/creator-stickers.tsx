"use client"

import { useEffect, useRef } from "react"
import { StickerWall, TileStats } from "@/components/feed/sticker-wall"
import { useAccountViews } from "@/hooks/use-account-views"
import { useStickerPages } from "@/hooks/use-sticker-pages"
import type { FeedSurface } from "@/lib/feed-analytics"
import type { Sticker } from "@/lib/types"

/**
 * Figurinhas de quem tem perfil, da mais nova para a mais velha: as de um perfil (`handle`) ou as de quem a conta
 * segue (aba "Seguindo"). Tocar abre o modo Assistir; a próxima página vem sozinha ao rolar.
 */
export function CreatorStickers({
  stickers: initial,
  nextCursor,
  handle,
  house = false,
  surface,
  testId,
}: {
  stickers: Sticker[]
  nextCursor: string | null
  /** Sem `handle` nem `house`: a aba "Seguindo". */
  handle?: string
  /** As do perfil da casa (figurinhascomaudio.app). */
  house?: boolean
  surface: Extract<FeedSurface, "perfil" | "seguindo">
  testId?: string
}) {
  useAccountViews()
  const { stickers, cursor, loading, failed, loadMore } = useStickerPages({
    stickers: initial,
    nextCursor,
    source: house ? { house: true } : handle ? { handle } : { following: true },
  })
  const sentinelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = sentinelRef.current
    if (!node || !cursor || failed || typeof IntersectionObserver === "undefined") return
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && void loadMore(), {
      rootMargin: "800px 0px",
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [cursor, failed, loadMore])

  return (
    <>
      <StickerWall
        stickers={stickers}
        testId={testId}
        surface={surface}
        tileOverlay={(sticker) => <TileStats sticker={sticker} />}
        hasMore={Boolean(cursor)}
        loadingMore={loading}
        loadFailed={failed}
        onNeedMore={() => void loadMore()}
      />
      <div ref={sentinelRef} className="mt-6 flex min-h-12 flex-col items-center gap-2" aria-live="polite">
        {cursor ? (
          failed ? (
            <button
              type="button"
              onClick={() => void loadMore()}
              className="h-12 rounded-full border border-[#111B21]/15 bg-white px-6 text-sm font-semibold outline-none hover:border-[#008069]/50 focus-visible:ring-4 focus-visible:ring-[#25D366]/40"
            >
              Tentar de novo
            </button>
          ) : loading ? (
            <span className="text-sm text-[#111B21]/55">Carregando…</span>
          ) : null
        ) : null}
      </div>
    </>
  )
}
