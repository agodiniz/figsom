"use client"

import { useRouter } from "next/navigation"
import { useCallback } from "react"
import { FeedWatch } from "@/components/feed/feed-watch"
import { useAccountViews } from "@/hooks/use-account-views"
import { useStickerPages } from "@/hooks/use-sticker-pages"
import type { Sticker } from "@/lib/types"

/** /feed/<id>: o modo Assistir começando na figurinha do link. Fechar leva para a grade do feed. */
export function FeedWatchPage({ stickers: initial, nextCursor }: { stickers: Sticker[]; nextCursor: string | null }) {
  const router = useRouter()
  useAccountViews()
  const { stickers, cursor, loading, failed, loadMore } = useStickerPages({ stickers: initial, nextCursor })
  const title = initial[0]?.title || "Figurinha"

  const onActiveChange = useCallback((sticker: Sticker) => {
    if (window.location.pathname !== `/feed/${sticker.id}`) window.history.replaceState(null, "", `/feed/${sticker.id}`)
  }, [])

  return (
    <>
      <h1 className="sr-only">{title}</h1>
      <FeedWatch
        stickers={stickers}
        startIndex={0}
        hasMore={Boolean(cursor)}
        loadingMore={loading}
        loadFailed={failed}
        onNeedMore={() => void loadMore()}
        onActiveChange={onActiveChange}
        onClose={() => router.replace("/feed")}
        surface="pagina_figurinha"
      />
    </>
  )
}
