"use client"

import { useRouter } from "next/navigation"
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react"
import { FeedPeek } from "@/components/feed/feed-peek"
import { FeedWatch } from "@/components/feed/feed-watch"
import { FeedSearch } from "@/components/feed/feed-search"
import { canAutoplayPreviews } from "@/components/gallery/sticker-card"
import { useMediaQuery } from "@/hooks/use-media-query"
import { useAccountViews } from "@/hooks/use-account-views"
import { useStickerPages } from "@/hooks/use-sticker-pages"
import { track, trackFeedDepth, trackFeedView } from "@/lib/analytics"
import { FEED_VIEW_AFTER_MS } from "@/lib/feed-analytics"
import { formatCount } from "@/lib/format"
import { parseSearch } from "@/lib/search-link"
import { MEDIA_RETRY_MS, mediaPath, mediaSrc, thumbSrc } from "@/lib/media-url"
import { CoverFallback } from "@/components/stickers/cover-fallback"
import { markSeen } from "@/lib/seen-stickers"
import type { Sticker } from "@/lib/types"

const LONG_PRESS_MS = 450
/** Tempo com a capa na tela para contar como vista (o mesmo do feed_figurinha_vista). */
const TILE_SEEN_AFTER_MS = FEED_VIEW_AFTER_MS

/**
 * Mosaico: no celular 3 colunas, com um destaque 2×2 a cada 6 capas, alternando esquerda e direita; no computador
 * 6 colunas, com um destaque a cada 9 (cada bloco de 2 linhas tem 1 destaque e 8 capas pequenas). Dense: as pequenas
 * preenchem os buracos ao lado do destaque.
 */
function isFeatured(index: number, wide: boolean) {
  return wide ? index % 18 === 0 || index % 18 === 9 : index % 12 === 0 || index % 12 === 6
}

function tileClass(index: number) {
  const narrow =
    index % 12 === 0 ? "col-span-2 row-span-2 col-start-1" : index % 12 === 6 ? "col-span-2 row-span-2 col-start-2" : ""
  const wide =
    index % 18 === 0
      ? "lg:col-span-2 lg:row-span-2 lg:col-start-1"
      : index % 18 === 9
        ? "lg:col-span-2 lg:row-span-2 lg:col-start-5"
        : narrow
          ? "lg:col-span-1 lg:row-span-1 lg:col-start-auto"
          : ""
  return `${narrow} ${wide}`.trim() || undefined
}

/**
 * O feed, como o Explorar do Instagram: busca no topo e um mosaico de capas em 3 colunas, colado nas bordas, com
 * destaques 2×2 que tocam sozinhos (mudos). Carrega sozinho ao rolar. Tocar abre o modo Assistir naquela figurinha,
 * com o endereço /feed/<id> (o voltar do aparelho fecha). Segurar abre a prévia com som e as ações. No computador,
 * passar o mouse toca a prévia muda.
 */
export function FeedExplore({
  stickers: initial,
  nextCursor,
  query,
  tag = null,
  search = true,
}: {
  stickers: Sticker[]
  nextCursor: string | null
  /** O texto da busca como a pessoa escreveu (nome ou link): a próxima página usa o mesmo. */
  query: string
  /** Hashtag do /explorar?tag= (lib/tags.ts): a próxima página usa a mesma. */
  tag?: string | null
  /** Mostra a barra de busca no topo (o /explorar com resultados põe a barra e as abas por fora). */
  search?: boolean
}) {
  const router = useRouter()
  useAccountViews()
  const wide = useMediaQuery("(min-width: 1024px)")
  const pages = useStickerPages({ stickers: initial, nextCursor, search: query || null, tag })
  const { stickers, cursor, loading, failed, loadMore } = pages
  const [watchAt, setWatchAt] = useState<number | null>(null)
  const [peekAt, setPeekAt] = useState<number | null>(null)
  const pushed = useRef(false)
  const lastSeen = useRef<string | null>(null)
  const sentinelRef = useRef<HTMLDivElement>(null)

  // Links antigos (/feed#figurinha-<id>) vão para o endereço próprio da figurinha.
  useEffect(() => {
    const { hash } = window.location
    if (hash.startsWith("#figurinha-")) router.replace(`/feed/${encodeURIComponent(hash.slice("#figurinha-".length))}`)
  }, [router])

  // Capa que ficou na tela por um tempo conta como vista: na próxima visita ela vai para o fim do feed. Também é o
  // feed_figurinha_vista do mosaico (uma vez por sessão) e a profundidade do feed_rolado.
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return
    const positions = new Map(stickers.map((sticker, index) => [sticker.id, index]))
    const timers = new Map<Element, number>()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.stickerId
          if (!id) continue
          if (entry.isIntersecting) {
            if (!timers.has(entry.target)) {
              timers.set(
                entry.target,
                window.setTimeout(() => {
                  markSeen(id)
                  observer.unobserve(entry.target)
                  const index = positions.get(id)
                  const sticker = index === undefined ? null : stickers[index]
                  if (sticker && index !== undefined) {
                    trackFeedView(sticker, { superficie: "mosaico", posicao: index + 1 })
                    trackFeedDepth("mosaico", index + 1)
                  }
                }, TILE_SEEN_AFTER_MS),
              )
            }
          } else {
            window.clearTimeout(timers.get(entry.target))
            timers.delete(entry.target)
          }
        }
      },
      { threshold: 0.6 },
    )
    for (const tile of document.querySelectorAll("[data-sticker-id]")) observer.observe(tile)
    return () => {
      observer.disconnect()
      for (const timer of timers.values()) window.clearTimeout(timer)
    }
  }, [stickers])

  // feed_busca_feita: só o tamanho do termo e quantas vieram, nunca o texto (pode ter dado pessoal).
  useEffect(() => {
    if (!query) return
    track("feed_busca_feita", {
      termo_tamanho: Array.from(query).length,
      aba: "figurinhas",
      tipo: parseSearch(query, window.location.hostname).kind === "name" ? "nome" : "link",
      qtd_resultados: initial.length,
      tem_mais: Boolean(nextCursor),
    })
    // Uma vez por busca: a lista monta de novo a cada termo (key em gallery-section.tsx).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query])

  // Rolagem infinita: perto do fim da grade, a próxima página já vem.
  useEffect(() => {
    const node = sentinelRef.current
    if (!node || !cursor || failed || typeof IntersectionObserver === "undefined") return
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && void loadMore(), {
      rootMargin: "800px 0px",
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [cursor, failed, loadMore])

  const openWatch = useCallback(
    (index: number) => {
      const sticker = stickers[index]
      if (!sticker) return
      setPeekAt(null)
      setWatchAt(index)
      lastSeen.current = sticker.id
      window.history.pushState(null, "", `/feed/${sticker.id}`)
      pushed.current = true
    },
    [stickers],
  )

  const afterClose = useCallback(() => {
    setWatchAt(null)
    pushed.current = false
    // Volta para a capa da última figurinha vista, como no Instagram.
    const id = lastSeen.current
    if (!id) return
    requestAnimationFrame(() => {
      const tile = document.getElementById(`figurinha-${id}`)
      tile?.scrollIntoView({ block: "center" })
      tile?.focus({ preventScroll: true })
    })
  }, [])

  const closeWatch = useCallback(() => {
    if (pushed.current) window.history.back()
    else afterClose()
  }, [afterClose])

  // O voltar do aparelho fecha o modo Assistir.
  useEffect(() => {
    if (watchAt === null) return
    const onPop = () => {
      if (!window.location.pathname.startsWith("/feed/")) afterClose()
    }
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [watchAt, afterClose])

  const onActiveChange = useCallback((sticker: Sticker) => {
    lastSeen.current = sticker.id
    if (window.location.pathname !== `/feed/${sticker.id}`) window.history.replaceState(null, "", `/feed/${sticker.id}`)
  }, [])

  return (
    <>
      {search ? <FeedSearch query={query} /> : null}

      <ul className="-mx-4 grid grid-flow-row-dense grid-cols-3 gap-0.5 sm:mx-0 sm:gap-1 lg:grid-cols-6" data-testid="feed-grid">
        {stickers.map((sticker, index) => {
          const featured = isFeatured(index, wide)
          return (
            <li key={sticker.id} className={tileClass(index)}>
              <FeedTile
                sticker={sticker}
                featured={featured}
                onOpen={() => openWatch(index)}
                onPeek={() => setPeekAt(index)}
              />
            </li>
          )
        })}
      </ul>

      <div ref={sentinelRef} className="mt-6 flex min-h-12 flex-col items-center gap-2" aria-live="polite">
        {cursor ? (
          failed ? (
            <>
              <p className="text-sm text-[#111B21]/55">Não deu para carregar mais figurinhas.</p>
              <button
                type="button"
                onClick={() => void loadMore()}
                className="h-12 rounded-full border border-[#111B21]/15 bg-white px-6 text-sm font-semibold outline-none hover:border-[#008069]/50 focus-visible:ring-4 focus-visible:ring-[#25D366]/40"
              >
                Tentar de novo
              </button>
            </>
          ) : loading ? (
            <span className="text-sm text-[#111B21]/55">Carregando…</span>
          ) : null
        ) : stickers.length > 6 ? (
          <span className="text-sm text-[#111B21]/45">Você chegou ao fim.</span>
        ) : null}
      </div>

      {peekAt !== null && stickers[peekAt] ? (
        <FeedPeek
          sticker={stickers[peekAt]}
          position={peekAt + 1}
          onClose={() => setPeekAt(null)}
          onWatch={() => openWatch(peekAt)}
        />
      ) : null}

      {watchAt !== null ? (
        <FeedWatch
          stickers={stickers}
          startIndex={watchAt}
          hasMore={Boolean(cursor)}
          loadingMore={loading}
          loadFailed={failed}
          onNeedMore={() => void loadMore()}
          onActiveChange={onActiveChange}
          onClose={closeWatch}
        />
      ) : null}
    </>
  )
}

/**
 * Capa do mosaico (também na página do pacote). Toque abre o modo Assistir; segurar abre a prévia; mouse em cima toca a prévia muda. Os destaques
 * tocam sozinhos, mudos, enquanto estão na tela (só em aparelho que aguenta).
 */
export function FeedTile({
  sticker,
  featured,
  onOpen,
  onPeek,
  overlay,
}: {
  sticker: Sticker
  featured: boolean
  onOpen: () => void
  onPeek: () => void
  /** Selos a mais sobre a capa (só texto e ícones: fica dentro do botão). */
  overlay?: ReactNode
}) {
  const ref = useRef<HTMLButtonElement>(null)
  const [hover, setHover] = useState(false)
  const [inView, setInView] = useState(false)
  const [posterViaProxy, setPosterViaProxy] = useState(false)
  const [posterBroken, setPosterBroken] = useState(false)
  const [videoViaProxy, setVideoViaProxy] = useState(false)
  const [videoReady, setVideoReady] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const pressed = useRef<{ x: number; y: number } | null>(null)
  const longPressed = useRef(false)
  const title = sticker.title || "Figurinha"
  const poster = posterViaProxy ? mediaPath(sticker.thumbnailUrl) : thumbSrc(sticker.thumbnailUrl, 384)
  const playing = hover || inView

  useEffect(() => () => window.clearTimeout(timer.current), [])

  // Destaque na tela toca sozinho; fora dela, o <video> sai do DOM.
  useEffect(() => {
    const node = ref.current
    if (!featured || !node || typeof IntersectionObserver === "undefined" || !canAutoplayPreviews()) return
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.6 })
    observer.observe(node)
    return () => observer.disconnect()
  }, [featured])

  function cancelPress() {
    window.clearTimeout(timer.current)
    pressed.current = null
  }

  function onPointerDown(event: ReactPointerEvent) {
    if (event.pointerType === "mouse") return
    longPressed.current = false
    pressed.current = { x: event.clientX, y: event.clientY }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      longPressed.current = true
      navigator.vibrate?.(10)
      onPeek()
    }, LONG_PRESS_MS)
  }

  function onPointerMove(event: ReactPointerEvent) {
    const start = pressed.current
    if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) cancelPress()
  }

  return (
    <button
      ref={ref}
      type="button"
      id={`figurinha-${sticker.id}`}
      data-testid="feed-tile"
      data-sticker-id={sticker.id}
      aria-label={`Assistir ${title}`}
      onClick={(event) => {
        if (longPressed.current) {
          event.preventDefault()
          longPressed.current = false
          return
        }
        onOpen()
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={cancelPress}
      onPointerCancel={cancelPress}
      onPointerEnter={(event) => event.pointerType === "mouse" && setHover(true)}
      onPointerLeave={() => {
        cancelPress()
        setHover(false)
        setVideoReady(false)
      }}
      onContextMenu={(event) => event.preventDefault()}
      className="group relative block aspect-square size-full touch-manipulation overflow-hidden bg-[#111B21]/10 outline-none select-none [-webkit-touch-callout:none] focus-visible:ring-4 focus-visible:ring-[#25D366] focus-visible:ring-inset"
    >
      {posterBroken ? (
        <CoverFallback className="absolute inset-0" logoClassName={featured ? "size-20" : "size-10"} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={poster}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          className="absolute inset-0 size-full object-cover"
          onError={() =>
            posterViaProxy ? setPosterBroken(true) : window.setTimeout(() => setPosterViaProxy(true), MEDIA_RETRY_MS)
          }
        />
      )}
      {playing ? (
        <video
          src={videoViaProxy ? mediaPath(sticker.videoUrl) : mediaSrc(sticker.videoUrl)}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          className={`absolute inset-0 size-full object-cover transition-opacity duration-150 ${videoReady ? "opacity-100" : "opacity-0"}`}
          onLoadedData={() => setVideoReady(true)}
          onError={() => !videoViaProxy && window.setTimeout(() => setVideoViaProxy(true), MEDIA_RETRY_MS)}
        />
      ) : null}
      <span className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/10" aria-hidden="true" />
      {/* Canto de cima: figurinha com som, como o selo de Reels. */}
      <SoundBadge className={`absolute top-2 right-2 text-white drop-shadow ${featured ? "size-6" : "size-[18px]"}`} />
      {sticker.sendCount ? (
        <span
          className={`absolute bottom-1.5 left-2 inline-flex items-center gap-1 font-semibold text-white tabular-nums [text-shadow:0_1px_3px_rgb(0_0_0/0.6)] ${featured ? "text-base" : "text-[13px]"}`}
        >
          <SendBadge className={featured ? "size-[18px]" : "size-3.5"} />
          {formatCount(sticker.sendCount)}
        </span>
      ) : null}
      {overlay}
    </button>
  )
}

function SoundBadge({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z" fill="currentColor" />
      <path d="M16 9a5 5 0 0 1 0 6" />
      <path d="M19.364 18.364a9 9 0 0 0 0-12.728" />
    </svg>
  )
}

/** Avião de papel: quantas vezes foi mandada no WhatsApp. */
function SendBadge({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z" />
      <path d="m21.854 2.147-10.94 10.939" />
    </svg>
  )
}
