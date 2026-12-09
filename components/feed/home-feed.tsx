"use client"

import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import { FeedTabs, type FeedTab } from "@/components/feed/feed-tabs"
import { FeedWatch } from "@/components/feed/feed-watch"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { PlayIcon } from "@/components/icons/play"
import { SearchIcon } from "@/components/icons/search"
import { CreatorLine } from "@/components/profile/creator-line"
import { CoverFallback } from "@/components/stickers/cover-fallback"
import { useAccountViews } from "@/hooks/use-account-views"
import { useStickerPages } from "@/hooks/use-sticker-pages"
import { categoryLabel } from "@/lib/categories"
import { formatClock, formatCount } from "@/lib/format"
import { MEDIA_RETRY_MS, mediaPath, mediaSrc } from "@/lib/media-url"
import type { WatchOpenVia } from "@/lib/feed-analytics"
import { categoryTag, tagPath } from "@/lib/tags"
import type { Sticker } from "@/lib/types"

/** Rolou isso para baixo a partir do topo da lista: entra no modo Assistir, como o Instagram faz com os Reels. */
const ENTER_WATCH_AFTER_PX = 48

/**
 * O feed, como a home do Instagram: abas "Para você" (de quem a conta segue primeiro, depois as sugestões) e
 * "Seguindo", e um cartão por figurinha com quem fez (a logo e figurinhascomaudio.app nas do coletor). Ao rolar, entra
 * no modo Assistir em tela cheia na figurinha que estava na tela, tocando com som. Fechar volta para os cartões, no
 * ponto em que parou; rolar de novo só entra outra vez depois de voltar ao topo (ou tocando num cartão).
 */
export function HomeFeed({
  tab,
  stickers: initial,
  nextCursor,
}: {
  tab: FeedTab
  stickers: Sticker[]
  nextCursor: string | null
}) {
  useAccountViews()
  const following = tab === "seguindo"
  const { stickers, cursor, loading, failed, loadMore } = useStickerPages({
    stickers: initial,
    nextCursor,
    source: following ? { following: true } : null,
  })
  const [watchAt, setWatchAt] = useState<number | null>(null)
  const [openVia, setOpenVia] = useState<WatchOpenVia>("toque")
  const pushed = useRef(false)
  const lastSeen = useRef<string | null>(null)
  const armed = useRef(true)
  const sentinelRef = useRef<HTMLDivElement>(null)

  // Links antigos (/feed#figurinha-<id>) vão para o endereço próprio da figurinha.
  useEffect(() => {
    const { hash } = window.location
    if (hash.startsWith("#figurinha-")) window.location.replace(`/feed/${encodeURIComponent(hash.slice("#figurinha-".length))}`)
  }, [])

  const openWatch = useCallback(
    (index: number, via: WatchOpenVia) => {
      const sticker = stickers[index]
      if (!sticker) return
      armed.current = false
      setOpenVia(via)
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
    const id = lastSeen.current
    if (!id) return
    requestAnimationFrame(() => {
      const card = document.getElementById(`cartao-${id}`)
      card?.scrollIntoView({ block: "center" })
      card?.querySelector<HTMLElement>("[data-card-open]")?.focus({ preventScroll: true })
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

  // Rolar a lista entra no modo Assistir na figurinha que está na tela. Depois de fechar, só volta a entrar sozinho
  // quando a pessoa sobe até o topo: dá para olhar os cartões sem ser puxada de volta.
  useEffect(() => {
    if (watchAt !== null || stickers.length === 0) return
    let from = window.scrollY
    function onScroll() {
      const y = window.scrollY
      if (!armed.current) {
        if (y < 8) armed.current = true
        from = y
        return
      }
      if (y - from < ENTER_WATCH_AFTER_PX) {
        if (y < from) from = y
        return
      }
      const cards = Array.from(document.querySelectorAll<HTMLElement>("[data-feed-card]"))
      const fold = window.innerHeight * 0.35
      const index = cards.findIndex((card) => card.getBoundingClientRect().bottom > fold)
      if (index >= 0) openWatch(index, "rolagem")
    }
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [watchAt, stickers.length, openWatch])

  // Rolagem infinita dos cartões.
  useEffect(() => {
    const node = sentinelRef.current
    if (!node || !cursor || failed || typeof IntersectionObserver === "undefined") return
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && void loadMore(), {
      rootMargin: "800px 0px",
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [cursor, failed, loadMore])

  const onActiveChange = useCallback((sticker: Sticker) => {
    lastSeen.current = sticker.id
    if (window.location.pathname !== `/feed/${sticker.id}`) window.history.replaceState(null, "", `/feed/${sticker.id}`)
  }, [])

  return (
    <>
      <ul className="mx-auto grid max-w-xl divide-y divide-[#111B21]/10" data-testid="home-feed">
        {stickers.map((sticker, index) => (
          <li key={sticker.id} className="py-5 first:pt-0">
            <FeedCard sticker={sticker} onOpen={() => openWatch(index, "toque")} />
          </li>
        ))}
      </ul>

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
        ) : stickers.length > 3 ? (
          <Link href="/explorar" className="text-sm font-semibold text-[#008069] hover:underline">
            Você viu tudo. Explorar mais figurinhas
          </Link>
        ) : null}
      </div>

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
          closeLabel="Fechar e voltar para o feed"
          surface={following ? "seguindo" : "para_voce"}
          openVia={openVia}
          topCenter={<FeedTabs active={tab} tone="dark" />}
        />
      ) : null}
    </>
  )
}

/** Barra do topo do feed: as abas e a lupa do Explorar. Gruda no topo ao rolar. */
export function FeedHeader({ tab }: { tab: FeedTab }) {
  return (
    <div className="sticky top-[calc(4rem+var(--notice-height,0px))] z-20 -mx-4 mb-4 grid grid-cols-[2.75rem_1fr_2.75rem] items-center border-b border-[#111B21]/8 bg-[#FCF5EB]/90 px-4 backdrop-blur-md">
      <span aria-hidden="true" />
      <FeedTabs active={tab} />
      <Link
        href="/explorar"
        aria-label="Explorar: buscar figurinhas, perfis e hashtags"
        data-testid="feed-explore-link"
        className="grid size-11 place-items-center rounded-full text-[#111B21] outline-none hover:bg-[#111B21]/5 focus-visible:ring-4 focus-visible:ring-[#25D366]/40"
      >
        <AnimatedIcon icon={SearchIcon} size={22} />
      </Link>
    </div>
  )
}

/** Cartão de uma figurinha no feed: quem fez, a capa quadrada (toque abre o modo Assistir), o nome e os números. */
function FeedCard({ sticker, onOpen }: { sticker: Sticker; onOpen: () => void }) {
  const [viaProxy, setViaProxy] = useState(false)
  const [broken, setBroken] = useState(false)
  const title = sticker.title || "Figurinha"
  const category = categoryLabel(sticker.category)
  const poster = viaProxy ? mediaPath(sticker.thumbnailUrl) : mediaSrc(sticker.thumbnailUrl)

  return (
    <article id={`cartao-${sticker.id}`} data-feed-card data-testid="feed-card" className="grid gap-3">
      {sticker.creator ? (
        <CreatorLine creator={sticker.creator} stickerId={sticker.id} tone="light" className="px-1" />
      ) : (
        // Conta sem perfil público (ou feita sem conta): continua anônima, mas o cartão começa igual aos outros.
        <div className="flex items-center gap-2.5 px-1" data-testid="sticker-creator-anon">
          <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-[#111B21]/10 text-[#111B21]/45">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21a8 8 0 0 1 16 0" />
            </svg>
          </span>
          <span className="grid leading-tight">
            <span className="text-sm font-bold text-[#111B21]/80">Alguém da comunidade</span>
            <span className="text-xs text-[#111B21]/50">Sem perfil público</span>
          </span>
        </div>
      )}
      <button
        type="button"
        data-card-open
        onClick={onOpen}
        aria-label={`Assistir ${title}`}
        className="group relative -mx-4 block aspect-square overflow-hidden bg-[#111B21] outline-none focus-visible:ring-4 focus-visible:ring-[#25D366] sm:mx-0 sm:rounded-3xl"
      >
        {broken ? (
          <CoverFallback className="absolute inset-0" logoClassName="size-20" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={poster}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => (viaProxy ? setBroken(true) : window.setTimeout(() => setViaProxy(true), MEDIA_RETRY_MS))}
            className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        )}
        <span className="absolute inset-0 grid place-items-center">
          <span className="grid size-16 place-items-center rounded-full bg-black/45 text-white backdrop-blur-sm">
            <AnimatedIcon icon={PlayIcon} size={30} />
          </span>
        </span>
        <span className="absolute right-3 bottom-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white tabular-nums">
          {formatClock(sticker.duration)}
        </span>
      </button>
      <div className="px-1">
        <h2 className="line-clamp-2 text-base leading-snug font-bold">{title}</h2>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#111B21]/60">
          {category && sticker.category ? (
            <Link href={tagPath(categoryTag(sticker.category), "cartao")} className="font-semibold text-[#008069] hover:underline">
              #{categoryTag(sticker.category)}
            </Link>
          ) : null}
          {sticker.reactionCount ? <span className="tabular-nums">♥ {formatCount(sticker.reactionCount)}</span> : null}
          {sticker.commentCount ? (
            <span className="tabular-nums">
              {formatCount(sticker.commentCount)} {sticker.commentCount === 1 ? "comentário" : "comentários"}
            </span>
          ) : null}
          {sticker.sendCount ? (
            <span className="tabular-nums">
              ↗ {formatCount(sticker.sendCount)} {sticker.sendCount === 1 ? "envio" : "envios"}
            </span>
          ) : null}
        </div>
      </div>
    </article>
  )
}
