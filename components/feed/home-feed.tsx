"use client"

import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import { FeedSpotProvider } from "@/components/feed/feed-spot"
import { StickerActions } from "@/components/feed/sticker-actions"
import { FeedTabs, type FeedTab } from "@/components/feed/feed-tabs"
import { FeedWatch } from "@/components/feed/feed-watch"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { PauseIcon } from "@/components/icons/pause"
import { PlayIcon } from "@/components/icons/play"
import { CreatorLine } from "@/components/profile/creator-line"
import { CoverFallback } from "@/components/stickers/cover-fallback"
import { useAccountViews } from "@/hooks/use-account-views"
import { useStickerPages } from "@/hooks/use-sticker-pages"
import { categoryLabel } from "@/lib/categories"
import { formatClock } from "@/lib/format"
import { MEDIA_RETRY_MS, mediaPath, mediaSrc } from "@/lib/media-url"
import { trackFeed, trackFeedView } from "@/lib/analytics"
import { FEED_VIEW_AFTER_MS, type FeedSurface } from "@/lib/feed-analytics"
import { markSeen } from "@/lib/seen-stickers"
import { recordSignal } from "@/lib/sticker-signals"
import { categoryTag, tagPath } from "@/lib/tags"
import type { Sticker } from "@/lib/types"

/** Avisa os outros cartões que este começou a tocar: só um toca por vez. */
const CARD_PLAYING_EVENT = "figsom:cartao-tocando"
/** O <video> dos cartões tocou, parou ou trocou de cartão: cada cartão confere se é o dele. */
const CARD_VIDEO_STATE_EVENT = "figsom:cartao-video"

/**
 * Um só <video> para todos os cartões, que muda de cartão. O Safari do iPhone só deixa tocar com som o elemento que
 * já tocou num toque da pessoa: com o mesmo elemento sempre, depois do primeiro play os próximos cartões tocam com
 * som sozinhos ao rolar.
 */
let cardVideo: HTMLVideoElement | null = null
/** O id da figurinha cujo cartão está com o <video>. */
let cardVideoOwner: string | null = null
/** A figurinha que está no <video> é da própria conta (não conta para a nota). */
let cardVideoMine = false
/**
 * Som ligado: a pessoa deu play num cartão. Daí em diante, o cartão que passa pelo meio da tela toca sozinho, com
 * som, como no Instagram. Pausar desliga.
 */
let cardSoundOn = false

function sharedCardVideo() {
  if (cardVideo) return cardVideo
  const video = document.createElement("video")
  video.loop = true
  video.playsInline = true
  video.setAttribute("playsinline", "")
  video.setAttribute("webkit-playsinline", "")
  video.preload = "auto"
  video.setAttribute("aria-hidden", "true")
  video.className = "pointer-events-none absolute inset-0 size-full object-cover"
  const notify = () => window.dispatchEvent(new Event(CARD_VIDEO_STATE_EVENT))
  for (const type of ["play", "playing", "pause", "emptied", "error"]) video.addEventListener(type, notify)
  // O vídeo deu a volta com som: ouviu o áudio até o fim (sinal da nota e vista completa da conta).
  let lastTime = 0
  video.addEventListener("loadstart", () => {
    lastTime = 0
  })
  video.addEventListener("timeupdate", () => {
    if (video.currentTime + 0.3 < lastTime && !video.muted && cardVideoOwner) {
      if (!cardVideoMine) recordSignal(cardVideoOwner, "completo")
      markSeen(cardVideoOwner, true)
    }
    lastTime = video.currentTime
  })
  cardVideo = video
  return video
}

/**
 * O feed, como a home do Instagram: abas "Para você" (de quem a conta segue primeiro, depois as sugestões) e
 * "Seguindo", e um cartão por figurinha com quem fez (a logo e figurinhascomaudio.app nas do coletor). O play toca a
 * figurinha com som ali no cartão; tocar no resto da figurinha abre o modo Assistir em tela cheia nela. Fechar volta
 * para os cartões, no ponto em que parou.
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
  const pushed = useRef(false)
  const lastSeen = useRef<string | null>(null)
  const sentinelRef = useRef<HTMLDivElement>(null)

  // Links antigos (/feed#figurinha-<id>) vão para o endereço próprio da figurinha.
  useEffect(() => {
    const { hash } = window.location
    if (hash.startsWith("#figurinha-")) window.location.replace(`/feed/${encodeURIComponent(hash.slice("#figurinha-".length))}`)
  }, [])

  const openWatch = useCallback(
    (index: number) => {
      const sticker = stickers[index]
      if (!sticker) return
      // O que tocava no cartão para: o modo Assistir toca por cima.
      window.dispatchEvent(new CustomEvent(CARD_PLAYING_EVENT, { detail: null }))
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
            <FeedCard
              sticker={sticker}
              position={index + 1}
              surface={following ? "seguindo" : "para_voce"}
              onOpen={() => openWatch(index)}
            />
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
          openVia="toque"
          topCenter={<FeedTabs active={tab} tone="dark" />}
        />
      ) : null}
    </>
  )
}

/** Barra do topo do feed: as abas. Gruda no topo ao rolar. O Explorar fica na barra de baixo. */
export function FeedHeader({ tab }: { tab: FeedTab }) {
  return (
    <div className="sticky top-[calc(4rem+var(--notice-height,0px))] z-20 -mx-4 mb-4 flex h-11 items-center justify-center border-b border-[#111B21]/8 bg-[#FCF5EB]/90 px-4 backdrop-blur-md">
      <FeedTabs active={tab} />
    </div>
  )
}

/**
 * Cartão de uma figurinha no feed: quem fez, a figurinha quadrada, o nome e os números. O botão de play toca com som
 * ali mesmo (e pausa); tocar no resto da figurinha abre o modo Assistir em tela cheia. Um cartão toca por vez, e
 * para quando sai da tela.
 */
function FeedCard({
  sticker,
  position,
  surface,
  onOpen,
}: {
  sticker: Sticker
  position: number
  surface: FeedSurface
  onOpen: () => void
}) {
  const [viaProxy, setViaProxy] = useState(false)
  const [broken, setBroken] = useState(false)
  const [playing, setPlaying] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const counted = useRef(false)
  const viaProxyRef = useRef(false)

  const start = useCallback(
    (how: "toque" | "autoplay") => {
      const box = boxRef.current
      if (!box) return
      const player = sharedCardVideo()
      if (cardVideoOwner !== sticker.id) {
        player.pause()
        viaProxyRef.current = false
        cardVideoOwner = sticker.id
        cardVideoMine = Boolean(sticker.isMine)
        player.src = mediaSrc(sticker.videoUrl)
        // Por baixo dos botões do cartão (o de abrir e o play), por cima da capa.
        box.insertBefore(player, box.querySelector("[data-card-open]"))
      }
      window.dispatchEvent(new CustomEvent(CARD_PLAYING_EVENT, { detail: sticker.id }))
      player.muted = false
      void player.play().catch(() => {
        // Sem o toque que libera o som (ou o navegador barrou): toca mudo e desliga o tocar sozinho.
        if (how === "autoplay") cardSoundOn = false
        player.muted = true
        void player.play().catch(() => undefined)
      })
      if (!counted.current) {
        counted.current = true
        trackFeed("feed_audio_tocado", sticker, { superficie: surface, posicao: position }, {
          iniciado_por: how,
          no_cartao: true,
          duracao_audio: sticker.duration,
        })
      }
    },
    [position, sticker, surface],
  )

  // O <video> tocou, parou ou foi para outro cartão: atualiza o botão deste.
  useEffect(() => {
    function sync() {
      const player = cardVideo
      const mine = cardVideoOwner === sticker.id && player !== null
      setPlaying(mine && !player.paused)
      // Não carregou pelo endereço direto: tenta uma vez pelo nosso servidor.
      if (mine && player.error && !viaProxyRef.current) {
        viaProxyRef.current = true
        player.src = mediaPath(sticker.videoUrl)
        void player.play().catch(() => undefined)
      }
    }
    window.addEventListener(CARD_VIDEO_STATE_EVENT, sync)
    window.addEventListener(CARD_PLAYING_EVENT, sync)
    return () => {
      window.removeEventListener(CARD_VIDEO_STATE_EVENT, sync)
      window.removeEventListener(CARD_PLAYING_EVENT, sync)
    }
  }, [sticker.id, sticker.videoUrl])

  // O modo Assistir abriu (CARD_PLAYING_EVENT sem id): o cartão que tocava para.
  useEffect(() => {
    function onOther(event: Event) {
      if ((event as CustomEvent<string | null>).detail === null && cardVideoOwner === sticker.id) cardVideo?.pause()
    }
    window.addEventListener(CARD_PLAYING_EVENT, onOther)
    return () => window.removeEventListener(CARD_PLAYING_EVENT, onOther)
  }, [sticker.id])

  // Vista: 1 s com 60% do cartão na tela (feed_figurinha_vista, sinal da nota e o "já vi" do feed).
  useEffect(() => {
    const box = boxRef.current
    if (!box || typeof IntersectionObserver === "undefined") return
    let timer: number | undefined
    const observer = new IntersectionObserver(
      ([entry]) => {
        window.clearTimeout(timer)
        if (!entry.isIntersecting) return
        timer = window.setTimeout(() => {
          trackFeedView(sticker, { superficie: surface, posicao: position })
          markSeen(sticker.id)
        }, FEED_VIEW_AFTER_MS)
      },
      { threshold: 0.6 },
    )
    observer.observe(box)
    return () => {
      observer.disconnect()
      window.clearTimeout(timer)
    }
  }, [position, sticker, surface])

  // Saiu da tela: para. Com o som ligado, o cartão que passa pelo meio da tela começa a tocar sozinho.
  useEffect(() => {
    const box = boxRef.current
    if (!box || typeof IntersectionObserver === "undefined") return
    const leave = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting && cardVideoOwner === sticker.id) cardVideo?.pause()
      },
      { threshold: 0.25 },
    )
    const center = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || !cardSoundOn || document.querySelector("[data-testid='feed-watch']")) return
        if (cardVideoOwner === sticker.id && cardVideo && !cardVideo.paused) return
        start("autoplay")
      },
      // Uma faixa no meio da tela: só um cartão passa por ela de cada vez.
      { rootMargin: "-40% 0px -40% 0px" },
    )
    leave.observe(box)
    center.observe(box)
    return () => {
      leave.disconnect()
      center.disconnect()
    }
  }, [sticker.id, start])

  // Saindo da página, o <video> para e solta o arquivo.
  useEffect(
    () => () => {
      if (cardVideoOwner !== sticker.id || !cardVideo) return
      cardVideo.pause()
      cardVideo.removeAttribute("src")
      cardVideo.load()
      cardVideo.remove()
      cardVideoOwner = null
    },
    [sticker.id],
  )

  // O play precisa acontecer dentro do toque (o Safari do iPhone barra o som depois). Liga o som do feed; pausar desliga.
  function togglePlay() {
    if (playing) {
      cardSoundOn = false
      cardVideo?.pause()
      return
    }
    cardSoundOn = true
    start("toque")
  }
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
      <div
        ref={boxRef}
        className="relative -mx-4 aspect-square overflow-hidden bg-[#111B21] sm:mx-0 sm:rounded-3xl"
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
            className="absolute inset-0 size-full object-cover"
          />
        )}
        {/* O <video> compartilhado dos cartões entra aqui quando este toca (sharedCardVideo). */}
        {/* A figurinha inteira abre o modo Assistir; o play, por cima, toca aqui. */}
        <button
          type="button"
          data-card-open
          onClick={onOpen}
          aria-label={`Abrir ${title} em tela cheia`}
          className="absolute inset-0 outline-none focus-visible:ring-4 focus-visible:ring-[#25D366] focus-visible:ring-inset sm:rounded-3xl"
        />
        <button
          type="button"
          onClick={togglePlay}
          aria-label={playing ? `Pausar ${title}` : `Ouvir ${title} aqui`}
          aria-pressed={playing}
          data-testid="card-play"
          className={`absolute top-1/2 left-1/2 grid size-16 -translate-x-1/2 -translate-y-1/2 touch-manipulation place-items-center rounded-full bg-black/45 text-white outline-none backdrop-blur-sm transition-opacity focus-visible:ring-4 focus-visible:ring-[#25D366] ${
            playing ? "opacity-0 hover:opacity-100 focus-visible:opacity-100" : "opacity-100"
          }`}
        >
          <AnimatedIcon key={String(playing)} icon={playing ? PauseIcon : PlayIcon} size={30} />
        </button>
        <span className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white tabular-nums">
          {formatClock(sticker.duration)}
        </span>
      </div>
      <div className="px-1">
        <h2 className="line-clamp-2 text-base leading-snug font-bold">{title}</h2>
        {category && sticker.category ? (
          <Link
            href={tagPath(categoryTag(sticker.category), "cartao")}
            className="mt-1 inline-block text-[13px] font-semibold text-[#008069] hover:underline"
          >
            #{categoryTag(sticker.category)}
          </Link>
        ) : null}
        {/* Rodapé como o do X: reagir, comentar, mandar no WhatsApp (com os envios), salvar e compartilhar. */}
        <FeedSpotProvider value={{ superficie: surface, posicao: position }}>
          <div className="mt-1">
            <StickerActions sticker={sticker} poster={poster} layout="bar" />
          </div>
        </FeedSpotProvider>
      </div>
    </article>
  )
}
