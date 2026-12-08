"use client"

import { useRouter } from "next/navigation"
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { FeedTile } from "@/components/feed/feed-explore"
import { FeedPeek } from "@/components/feed/feed-peek"
import { FeedWatch } from "@/components/feed/feed-watch"
import { useStickerCommentCount } from "@/lib/comment-store"
import type { FeedSurface } from "@/lib/feed-analytics"
import { formatCount } from "@/lib/format"
import { useStickerReaction } from "@/lib/reaction-store"
import type { Sticker } from "@/lib/types"

/** Marca no endereço enquanto o modo Assistir está aberto: o voltar do aparelho fecha, como no feed. */
const WATCH_HASH = "#assistir"

/**
 * Grade de capas como a do feed, para listas que não são o feed (pacote, "Minhas figurinhas"): tocar abre o modo
 * Assistir (com reações e comentários) seguindo pelas outras da lista; segurar abre a prévia. Ao fechar o modo
 * Assistir a página recarrega, porque "Salvar" ali pode ter mudado a lista.
 */
export function StickerWall({
  stickers,
  testId,
  tileOverlay,
  tileExtra,
  peekExtra,
  hasMore = false,
  loadingMore = false,
  loadFailed = false,
  onNeedMore = noop,
  surface,
}: {
  stickers: Sticker[]
  /** Que lista é, para os eventos do PostHog do modo Assistir e da prévia: `home`, `pacote` ou `minhas`. */
  surface: FeedSurface
  testId?: string
  /** Selos sobre a capa (dentro do botão da capa: sem nada clicável). */
  tileOverlay?: (sticker: Sticker) => ReactNode
  /** Botão sobre a capa, ao lado do botão dela (como "tirar" ao passar o mouse). */
  tileExtra?: (sticker: Sticker) => ReactNode
  /** Ação a mais na prévia do toque longo. `close` fecha a prévia. */
  peekExtra?: (sticker: Sticker, close: () => void) => ReactNode
  /** Lista com mais páginas (home): o modo Assistir pede a próxima perto do fim. */
  hasMore?: boolean
  loadingMore?: boolean
  loadFailed?: boolean
  onNeedMore?: () => void
}) {
  const router = useRouter()
  const [watchAt, setWatchAt] = useState<number | null>(null)
  const [peekAt, setPeekAt] = useState<number | null>(null)
  const pushed = useRef(false)
  const lastSeen = useRef<string | null>(null)

  const openWatch = useCallback(
    (index: number) => {
      const sticker = stickers[index]
      if (!sticker) return
      setPeekAt(null)
      setWatchAt(index)
      lastSeen.current = sticker.id
      window.history.pushState(null, "", `${window.location.pathname}${window.location.search}${WATCH_HASH}`)
      pushed.current = true
    },
    [stickers],
  )

  const afterClose = useCallback(() => {
    setWatchAt(null)
    pushed.current = false
    router.refresh()
    // Volta para a capa da última figurinha vista.
    const id = lastSeen.current
    if (!id) return
    requestAnimationFrame(() => {
      const tile = document.getElementById(`figurinha-${id}`)
      tile?.scrollIntoView({ block: "center" })
      tile?.focus({ preventScroll: true })
    })
  }, [router])

  const closeWatch = useCallback(() => {
    if (pushed.current) window.history.back()
    else afterClose()
  }, [afterClose])

  // O voltar do aparelho fecha o modo Assistir.
  useEffect(() => {
    if (watchAt === null) return
    const onPop = () => {
      if (window.location.hash !== WATCH_HASH) afterClose()
    }
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [watchAt, afterClose])

  const onActiveChange = useCallback((sticker: Sticker) => {
    lastSeen.current = sticker.id
  }, [])

  const closePeek = useCallback(() => setPeekAt(null), [])
  const peeked = peekAt !== null ? stickers[peekAt] : null

  return (
    <>
      <ul className="-mx-4 grid grid-cols-3 gap-0.5 sm:mx-0 sm:gap-1 lg:grid-cols-6" data-testid={testId}>
        {stickers.map((sticker, index) => (
          <li key={sticker.id} className="group/tile relative">
            <FeedTile
              sticker={sticker}
              featured={false}
              onOpen={() => openWatch(index)}
              onPeek={() => setPeekAt(index)}
              overlay={tileOverlay?.(sticker)}
            />
            {tileExtra?.(sticker)}
          </li>
        ))}
      </ul>

      {peeked && peekAt !== null ? (
        <FeedPeek
          sticker={peeked}
          position={peekAt + 1}
          onClose={closePeek}
          onWatch={() => openWatch(peekAt)}
          extra={peekExtra?.(peeked, closePeek)}
        />
      ) : null}

      {watchAt !== null ? (
        <FeedWatch
          stickers={stickers}
          startIndex={Math.min(watchAt, stickers.length - 1)}
          hasMore={hasMore}
          loadingMore={loadingMore}
          loadFailed={loadFailed}
          onNeedMore={onNeedMore}
          onActiveChange={onActiveChange}
          onClose={closeWatch}
          surface={surface}
        />
      ) : null}
    </>
  )
}

function noop() {}

/**
 * Botão redondo sobre a capa que só aparece com mouse em cima (ou no foco do teclado), porque com mouse não há toque
 * longo. Falta o canto (como "top-2 left-2").
 */
export const tileHoverButton =
  "absolute hidden size-9 place-items-center rounded-full bg-black/60 text-white opacity-0 outline-none transition-opacity group-hover/tile:opacity-100 hover:bg-black/80 focus-visible:opacity-100 focus-visible:ring-4 focus-visible:ring-[#25D366] disabled:opacity-60 [@media(hover:hover)]:grid"

/** Botão de ação a mais na prévia do toque longo. */
export const peekExtraButton =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full text-sm font-semibold outline-none disabled:opacity-50"

/** Dica embaixo da grade: uma para toque, outra para mouse. */
export function WallHint({ touch, mouse }: { touch: string; mouse: string }) {
  return (
    <p className="mt-3 text-center text-xs text-[#111B21]/50">
      <span className="[@media(hover:hover)]:hidden">{touch}</span>
      <span className="hidden [@media(hover:hover)]:inline">{mouse}</span>
    </p>
  )
}

/**
 * Embaixo à direita da capa: reações e comentários, contando os desta visita (de quando a pessoa reage ou comenta no
 * modo Assistir). Nada quando não há nenhum.
 */
export function TileStats({ sticker }: { sticker: Sticker }) {
  const reactions = useStickerReaction(sticker).count
  const comments = useStickerCommentCount(sticker)
  if (reactions === 0 && comments === 0) return null
  return (
    <span className="absolute right-2 bottom-1.5 inline-flex items-center gap-2 text-[13px] font-semibold text-white tabular-nums [text-shadow:0_1px_3px_rgb(0_0_0/0.6)]">
      {reactions > 0 ? (
        <span className="inline-flex items-center gap-0.5">
          <HeartBadge className="size-3.5" />
          {formatCount(reactions)}
          <span className="sr-only">{reactions === 1 ? "reação" : "reações"}</span>
        </span>
      ) : null}
      {comments > 0 ? (
        <span className="inline-flex items-center gap-0.5">
          <BubbleBadge className="size-3.5" />
          {formatCount(comments)}
          <span className="sr-only">{comments === 1 ? "comentário" : "comentários"}</span>
        </span>
      ) : null}
    </span>
  )
}

function HeartBadge({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
      <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
    </svg>
  )
}

function BubbleBadge({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
      <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
    </svg>
  )
}
