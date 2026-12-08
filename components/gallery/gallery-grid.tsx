"use client"

import { StickerWall, TileStats, WallHint } from "@/components/feed/sticker-wall"
import { useStickerPages } from "@/hooks/use-sticker-pages"
import { authClient } from "@/lib/auth-client"
import type { Sticker } from "@/lib/types"

/**
 * Grade da home, no jeito do feed (StickerWall): capas com reações e comentários; tocar assiste (com reações e
 * comentários), segurar abre a prévia. A primeira página vem do servidor; "Carregar mais" (e o fim do modo
 * Assistir) busca a próxima em /api/stickers.
 */
export function GalleryGrid({
  stickers: initial,
  nextCursor: initialCursor = null,
  search = null,
  category = null,
  loadMoreForGuestsOnly = false,
}: {
  stickers: Sticker[]
  nextCursor?: string | null
  search?: string | null
  category?: string | null
  /** Na home, quem tem conta vai ao feed; só o visitante carrega mais ali mesmo. */
  loadMoreForGuestsOnly?: boolean
}) {
  const { data: session, isPending } = authClient.useSession()
  const canLoadMore = !loadMoreForGuestsOnly || (!isPending && !session)
  const { stickers, cursor, loading, failed, loadMore } = useStickerPages({
    stickers: initial,
    nextCursor: initialCursor,
    search,
    category,
  })

  return (
    <>
      <StickerWall
        surface="home"
        stickers={stickers}
        testId="home-grid"
        tileOverlay={(sticker) => <TileStats sticker={sticker} />}
        hasMore={Boolean(cursor) && canLoadMore}
        loadingMore={loading}
        loadFailed={failed}
        onNeedMore={() => void loadMore()}
      />
      <WallHint touch="Toque para assistir com som. Segure para ver as ações." mouse="Clique para assistir com som." />
      {cursor && canLoadMore ? (
        <div className="mt-6 flex flex-col items-center gap-2" aria-live="polite">
          <button
            type="button"
            onClick={() => void loadMore()}
            disabled={loading}
            aria-busy={loading}
            className="h-12 rounded-full border border-[#111B21]/15 bg-white px-6 text-sm font-semibold transition-colors outline-none hover:border-[#008069]/50 focus-visible:ring-4 focus-visible:ring-[#25D366]/40 disabled:cursor-wait disabled:opacity-70"
          >
            {loading ? "Carregando…" : failed ? "Tentar de novo" : "Carregar mais"}
          </button>
          {failed && !loading ? <p className="text-sm text-[#111B21]/55">Não deu para carregar mais figurinhas.</p> : null}
        </div>
      ) : null}
    </>
  )
}
