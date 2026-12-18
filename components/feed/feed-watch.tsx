"use client"

import Link from "next/link"
import { AnimatePresence, motion } from "motion/react"
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react"
import { Logo } from "@/components/brand/logo"
import { ReactionBadge, ReactionSummary, useReactToSticker } from "@/components/feed/reactions"
import { CommentPreview } from "@/components/feed/comments"
import { FeedSpotProvider } from "@/components/feed/feed-spot"
import { useWatchTelemetry } from "@/components/feed/use-watch-telemetry"
import { StickerActions } from "@/components/feed/sticker-actions"
import { CreatorLine } from "@/components/profile/creator-line"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { VolumeOffIcon, VolumeOnIcon } from "@/components/icons/custom"
import { PlayIcon } from "@/components/icons/play"
import { pooledVideo, unlockPooledVideos } from "@/components/feed/video-pool"
import { XIcon } from "@/components/icons/x"
import { trackFeed, trackFeedDepth, trackFeedView } from "@/lib/analytics"
import { categoryLabel } from "@/lib/categories"
import { categoryTag, tagPath } from "@/lib/tags"
import { FEED_VIEW_AFTER_MS, sharedFrom, type FeedSpot, type FeedSurface, type WatchOpenVia } from "@/lib/feed-analytics"
import { formatClock, formatCount } from "@/lib/format"
import { MEDIA_RETRY_MS, mediaPath, mediaSrc } from "@/lib/media-url"
import { CoverFallback } from "@/components/stickers/cover-fallback"
import { DEFAULT_REACTION, type Reaction } from "@/lib/reactions"
import { markSeen } from "@/lib/seen-stickers"
import { WHATSAPP_STICKER_SECONDS } from "@/lib/sticker-versions"
import type { Sticker } from "@/lib/types"

/** Quantas telas de cada lado do vídeo atual têm conteúdo montado. O resto é só a altura. */
const MOUNTED_AROUND = 2
/** Tempo na tela para a figurinha contar como vista (e ir para o fim do feed na próxima visita). */
const SEEN_AFTER_MS = 1500
/** Faltando isso para o fim, a próxima página já é pedida. */
const PREFETCH_AHEAD = 5
const DOUBLE_TAP_MS = 300

/**
 * Modo Assistir: uma figurinha por tela, rolando na vertical com encaixe (scroll-snap), como TikTok e Reels.
 * O primeiro toque liga o som para a sessão inteira; daí em diante cada figurinha que entra já toca com som
 * (quando o navegador deixa; se não deixar, toca muda e pede um toque). Toque pausa; toque duplo reage com "amei".
 * Só existe <video> para a figurinha atual e as vizinhas.
 */
export function FeedWatch({
  stickers,
  startIndex,
  hasMore,
  loadingMore,
  loadFailed,
  onNeedMore,
  onActiveChange,
  onClose,
  surface = "assistir",
  topCenter,
  closeLabel = "Fechar e voltar para a grade",
  openVia,
}: {
  stickers: Sticker[]
  startIndex: number
  hasMore: boolean
  loadingMore: boolean
  loadFailed: boolean
  onNeedMore: () => void
  onActiveChange?: (sticker: Sticker, index: number) => void
  onClose: () => void
  /** Onde o modo Assistir abriu, para os eventos do PostHog: da grade do feed, do link /feed/<id> ou de uma lista. */
  surface?: FeedSurface
  /** No meio da barra do topo, entre fechar e o som: as abas "Para você" e "Seguindo" do feed. */
  topCenter?: ReactNode
  closeLabel?: string
  /** No /feed: o modo Assistir abriu rolando os cartões ou tocando num deles (vai no feed_figurinha_aberta). */
  openVia?: WatchOpenVia
}) {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const [active, setActive] = useState(startIndex)
  const [paused, setPaused] = useState(false)
  const [bursts, setBursts] = useState<{ id: number; x: number; y: number; reaction: Reaction }[]>([])
  const soundOn = useSessionSound()
  const autoplay = useAutoplayAllowed()
  const total = stickers.length + 1 // + a tela do fim

  // Abre já na figurinha escolhida, sem animação de rolagem.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current
    if (scroller) scroller.scrollTop = startIndex * scroller.clientHeight
    // Só na abertura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // feed_figurinha_aberta: a figurinha em que o modo Assistir abriu, e de onde a pessoa veio.
  useEffect(() => {
    const first = stickers[startIndex]
    if (!first) return
    const shared = sharedFrom(window.location.search)
    const origem = shared ? "compartilhamento" : surface === "pagina_figurinha" ? "link" : surface === "assistir" ? "feed" : surface
    trackFeed("feed_figurinha_aberta", first, { superficie: surface, posicao: startIndex + 1 }, {
      origem,
      ...(shared ? { canal: shared.canal } : {}),
      ...(openVia ? { via: openVia } : {}),
    })
    // Só na abertura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // A página de trás não rola enquanto o modo Assistir está aberto; o foco começa no "Fechar".
  useEffect(() => {
    const root = document.documentElement
    const previous = root.style.overflow
    root.style.overflow = "hidden"
    closeRef.current?.focus({ preventScroll: true })
    return () => {
      root.style.overflow = previous
    }
  }, [])

  const onScroll = useCallback(() => {
    const scroller = scrollerRef.current
    if (!scroller || !scroller.clientHeight) return
    const index = Math.min(total - 1, Math.max(0, Math.round(scroller.scrollTop / scroller.clientHeight)))
    if (index === active) return
    setActive(index)
    setPaused(false)
  }, [total, active])

  const current = stickers[active]
  useEffect(() => {
    if (current) onActiveChange?.(current, active)
  }, [current, active, onActiveChange])

  const currentId = current?.id
  useEffect(() => {
    if (!currentId) return
    const timer = window.setTimeout(() => markSeen(currentId), SEEN_AFTER_MS)
    return () => window.clearTimeout(timer)
  }, [currentId])

  // feed_figurinha_vista depois de 1 s na tela (uma vez por sessão) e feed_rolado a cada 10 posições.
  useEffect(() => {
    if (!current) return
    trackFeedDepth(surface, active + 1)
    const timer = window.setTimeout(
      () => trackFeedView(current, { superficie: surface, posicao: active + 1 }),
      FEED_VIEW_AFTER_MS,
    )
    return () => window.clearTimeout(timer)
    // A figurinha muda com o id; o objeto pode ser outro só porque a lista cresceu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId, active, surface])

  useEffect(() => {
    if (hasMore && !loadingMore && !loadFailed && active >= stickers.length - PREFETCH_AHEAD) onNeedMore()
  }, [active, stickers.length, hasMore, loadingMore, loadFailed, onNeedMore])

  const goTo = useCallback(
    (index: number) => {
      const scroller = scrollerRef.current
      if (!scroller) return
      const target = Math.min(total - 1, Math.max(0, index))
      const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches
      scroller.scrollTo({ top: target * scroller.clientHeight, behavior: smooth ? "smooth" : "auto" })
    },
    [total],
  )

  // Teclado: ↑/↓ (e J/K) trocam, espaço pausa, M liga o som, Esc fecha. Com uma folha aberta, ela cuida das teclas.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
      if (document.querySelector("dialog[open], [role='dialog'][data-state='open']")) return
      const typing = event.target instanceof HTMLElement && event.target.closest("input, textarea, select")
      if (typing) return
      const key = event.key.toLowerCase()
      if (key === "escape") {
        event.preventDefault()
        onClose()
      } else if (key === "arrowdown" || key === "pagedown" || key === "j") {
        event.preventDefault()
        goTo(active + 1)
      } else if (key === "arrowup" || key === "pageup" || key === "k") {
        event.preventDefault()
        goTo(active - 1)
      } else if (key === "m") {
        setSessionSound(!soundOn)
      } else if (key === " " && !(event.target instanceof HTMLElement && event.target.closest("button, a"))) {
        event.preventDefault()
        setPaused((value) => !value)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [active, goTo, onClose, soundOn])

  // Toque duplo reagiu: a reação sobe do ponto do toque, como o coração do Instagram.
  const onReactBurst = useCallback((reaction: Reaction, x: number, y: number) => {
    const id = Date.now() + Math.random()
    setBursts((list) => [...list, { id, x, y, reaction }])
    window.setTimeout(() => setBursts((list) => list.filter((burst) => burst.id !== id)), 800)
  }, [])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Assistir figurinhas"
      data-testid="feed-watch"
      className="fixed inset-0 z-[70] bg-black text-white"
    >
      <div
        ref={scrollerRef}
        onScroll={onScroll}
        className="h-dvh snap-y snap-mandatory overflow-y-scroll overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {stickers.map((sticker, index) => (
          <WatchSlide
            key={sticker.id}
            index={index}
            sticker={sticker}
            mounted={Math.abs(index - active) <= MOUNTED_AROUND}
            near={Math.abs(index - active) <= 1}
            active={index === active}
            next={index === active + 1}
            paused={paused}
            setPaused={setPaused}
            soundOn={soundOn}
            autoplay={autoplay}
            onReactBurst={onReactBurst}
            surface={surface}
          />
        ))}
        <EndSlide hasMore={hasMore} failed={loadFailed} onRetry={onNeedMore} onClose={onClose} />
      </div>

      {/* Barra do topo: fechar e som. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between bg-gradient-to-b from-black/50 to-transparent px-3 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-6">
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          className={topButton}
        >
          <AnimatedIcon icon={XIcon} size={22} />
        </button>
        {topCenter ? <div className="pointer-events-auto min-w-0">{topCenter}</div> : null}
        <button
          type="button"
          onClick={() => setSessionSound(!soundOn)}
          aria-pressed={soundOn}
          aria-label={soundOn ? "Tirar o som" : "Ligar o som"}
          className={topButton}
        >
          <AnimatedIcon key={String(soundOn)} icon={soundOn ? VolumeOnIcon : VolumeOffIcon} size={22} autoplay />
        </button>
      </div>

      {/* Setas no computador, ao lado do vídeo. */}
      <div className="absolute top-1/2 right-4 z-20 hidden -translate-y-1/2 flex-col gap-3 lg:flex">
        <button type="button" onClick={() => goTo(active - 1)} disabled={active === 0} aria-label="Figurinha anterior" className={arrowButton}>
          <Chevron up />
        </button>
        <button type="button" onClick={() => goTo(active + 1)} disabled={active >= total - 1} aria-label="Próxima figurinha" className={arrowButton}>
          <Chevron />
        </button>
      </div>

      <AnimatePresence>
        {bursts.map((burst) => (
          <motion.span
            key={burst.id}
            aria-hidden="true"
            className="pointer-events-none fixed z-30 -translate-x-1/2 -translate-y-1/2"
            style={{ left: burst.x, top: burst.y }}
            initial={{ scale: 0, opacity: 0, rotate: -15 }}
            animate={{ scale: [0, 1.25, 1], opacity: [0, 1, 1], rotate: 0 }}
            exit={{ scale: 1.4, opacity: 0, y: -60 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
          >
            <ReactionBadge reaction={burst.reaction} className="size-24 shadow-2xl" iconSize={48} autoplay />
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  )
}

function WatchSlide({
  index,
  sticker,
  mounted,
  near,
  active,
  next,
  paused,
  setPaused,
  soundOn,
  autoplay,
  onReactBurst,
  surface,
}: {
  index: number
  sticker: Sticker
  mounted: boolean
  near: boolean
  active: boolean
  next: boolean
  paused: boolean
  setPaused: (update: (value: boolean) => boolean) => void
  soundOn: boolean
  autoplay: boolean
  onReactBurst: (reaction: Reaction, x: number, y: number) => void
  surface: FeedSurface
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const videoHostRef = useRef<HTMLDivElement>(null)
  const progressRef = useRef<HTMLSpanElement>(null)
  const lastTap = useRef<{ time: number; action: "sound" | "pause" | "play" } | null>(null)
  const [viaProxy, setViaProxy] = useState(false)
  const [broken, setBroken] = useState(false)
  const [posterViaProxy, setPosterViaProxy] = useState(false)
  const [posterBroken, setPosterBroken] = useState(false)
  // Endereço do vídeo que já tem imagem: o <video> reaproveitado pode ainda estar com o da figurinha anterior.
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null)
  // O navegador recusou tocar com som sem um toque nesta figurinha: toca muda e pede o toque.
  const [needsTap, setNeedsTap] = useState(false)
  // Sem autoplay (economia de dados, reduzir movimento), cada figurinha espera o toque para começar.
  const [started, setStarted] = useState(false)
  const title = sticker.title || "Figurinha"
  const source = viaProxy ? mediaPath(sticker.videoUrl) : mediaSrc(sticker.videoUrl)
  const poster = posterViaProxy ? mediaPath(sticker.thumbnailUrl) : mediaSrc(sticker.thumbnailUrl)
  const category = categoryLabel(sticker.category)
  const waiting = !autoplay && !started
  const spot: FeedSpot = useMemo(() => ({ superficie: surface, posicao: index + 1 }), [surface, index])
  const { state: reaction, react } = useReactToSticker(sticker, spot)

  // Põe na tela o <video> reaproveitado desta vaga (ver video-pool): é ele que já foi liberado para tocar com som.
  const attached = near && !broken
  useEffect(() => {
    const host = videoHostRef.current
    if (!attached || !host) return
    const video = pooledVideo(index)
    const onLoaded = () => setLoadedSrc(video.getAttribute("src"))
    const onError = () => {
      if (viaProxy) setBroken(true)
      else window.setTimeout(() => setViaProxy(true), MEDIA_RETRY_MS)
    }
    video.addEventListener("loadeddata", onLoaded)
    video.addEventListener("error", onError)
    video.muted = true
    if (video.getAttribute("src") !== source) video.src = source
    // Mesmo vídeo de antes, já carregado: o "loadeddata" não vem de novo.
    else if (video.readyState >= 2) queueMicrotask(onLoaded)
    host.appendChild(video)
    videoRef.current = video
    return () => {
      video.removeEventListener("loadeddata", onLoaded)
      video.removeEventListener("error", onError)
      if (video.parentNode === host) {
        video.pause()
        host.removeChild(video)
      }
      if (videoRef.current === video) videoRef.current = null
    }
  }, [attached, index, source, viaProxy])

  useEffect(() => {
    const video = videoRef.current
    if (video) video.preload = active || next ? "auto" : "metadata"
  }, [active, next, attached])

  // Toca, pausa e liga o som conforme a figurinha atual, a pausa e o som da sessão.
  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    if (!active) {
      video.pause()
      video.currentTime = 0
      return
    }
    if (paused || waiting) {
      video.pause()
      return
    }
    video.muted = !soundOn
    video.play().catch(() => {
      if (video.muted) return
      video.muted = true
      setNeedsTap(true)
      void video.play().catch(() => undefined)
    })
  }, [active, paused, soundOn, waiting, attached, source])

  const { onLoop, onSoundTap } = useWatchTelemetry({ sticker, spot, active, attached, source, videoRef })

  // Saindo da tela, esquece o "toque para ouvir" e o "começou"; o <video> que sai do DOM volta invisível.
  const [seen, setSeen] = useState({ active, near })
  if (seen.active !== active || seen.near !== near) {
    setSeen({ active, near })
    if (!active) {
      setNeedsTap(false)
      setStarted(false)
    }
    if (!near) setLoadedSrc(null)
  }

  // Deu a volta no loop: assistiu até o fim, sinal de gosto que a conta guarda (lib/stickers.ts, favoriteCategories).
  useEffect(() => {
    const video = videoRef.current
    if (!active || !attached || !video) return
    let last = 0
    let done = false
    const onTime = () => {
      if (video.duration && last > video.duration * 0.8 && video.currentTime < last) {
        onLoop(!video.muted)
        if (!done) {
          done = true
          markSeen(sticker.id, true)
        }
      }
      last = video.currentTime
    }
    video.addEventListener("timeupdate", onTime)
    return () => video.removeEventListener("timeupdate", onTime)
  }, [active, attached, source, sticker.id, onLoop])

  // Barra de progresso do loop, sem re-render: só o transform muda.
  useEffect(() => {
    if (!active) return
    let frame = 0
    const tick = () => {
      const video = videoRef.current
      const bar = progressRef.current
      if (video && bar && video.duration) bar.style.transform = `scaleX(${video.currentTime / video.duration})`
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [active])

  // O play com som precisa acontecer dentro do toque (o Safari do iPhone barra depois).
  function onTap(event: ReactMouseEvent<HTMLButtonElement>) {
    const video = videoRef.current
    const now = performance.now()
    const last = lastTap.current
    if (last && now - last.time < DOUBLE_TAP_MS) {
      lastTap.current = null
      // O primeiro toque pausou ou retomou: desfaz, o toque duplo é só para reagir.
      if (last.action !== "sound") {
        setPaused((value) => !value)
        if (video?.paused) void video.play().catch(() => undefined)
        else video?.pause()
      }
      // Como no Instagram, toque duplo só reage: quem já reagiu continua com a reação (e vê ela subir de novo).
      const shown = reaction.mine ?? DEFAULT_REACTION
      if (reaction.mine || react(DEFAULT_REACTION, "duplo_toque")) onReactBurst(shown, event.clientX, event.clientY)
      return
    }

    let action: "sound" | "pause" | "play"
    if (!soundOn || needsTap || waiting) {
      action = "sound"
      onSoundTap()
      setSessionSound(true)
      setNeedsTap(false)
      setStarted(true)
      setPaused(() => false)
      if (video) {
        video.muted = false
        void video.play().catch(() => {
          video.muted = true
          setNeedsTap(true)
        })
      }
    } else if (paused) {
      action = "play"
      setPaused(() => false)
      void video?.play().catch(() => undefined)
    } else {
      action = "pause"
      setPaused(() => true)
      video?.pause()
    }
    lastTap.current = { time: now, action }
  }

  const hint = !active
    ? null
    : waiting
      ? "Toque para ver com som"
      : needsTap || !soundOn
        ? "Toque para ouvir"
        : null

  return (
    <FeedSpotProvider value={spot}>
      <section
        aria-label={title}
        inert={!active}
        className="relative h-dvh w-full snap-start snap-always overflow-hidden"
      >
        {mounted ? (
          <>
            {/* Fundo: a própria capa, ampliada e desfocada, no lugar de faixas pretas. */}
            {posterBroken ? null : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={poster}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 size-full scale-125 object-cover opacity-55 blur-2xl"
              />
            )}
            <div className="absolute inset-0 bg-black/35" />

            <div className="relative z-10 flex h-full items-center justify-center sm:gap-5 sm:px-6">
              <div className="relative w-full sm:w-auto">
                <div className="relative mx-auto aspect-square w-full max-w-[min(100vw,calc(100dvh-18rem))] overflow-hidden bg-[#111B21] sm:w-[min(72dvh,600px)] sm:max-w-none sm:rounded-[2rem] sm:shadow-2xl">
                  {posterBroken ? (
                    <CoverFallback className="absolute inset-0" logoClassName="size-24" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={poster}
                      alt=""
                      decoding="async"
                      className="absolute inset-0 size-full object-cover"
                      onError={() =>
                        posterViaProxy
                          ? setPosterBroken(true)
                          : window.setTimeout(() => setPosterViaProxy(true), MEDIA_RETRY_MS)
                      }
                    />
                  )}
                  {/* /feed/<id>: o HTML do servidor já traz o <video>, para o Google ver que o vídeo é o conteúdo da
                      página. Sai quando o player reaproveitado carrega. preload="none": não baixa nada a mais. */}
                  {surface === "pagina_figurinha" && index === 0 && !broken && !(attached && loadedSrc === source) ? (
                    <video
                      src={source}
                      poster={poster}
                      preload="none"
                      muted
                      playsInline
                      aria-hidden="true"
                      className="absolute inset-0 size-full object-cover"
                    />
                  ) : null}
                  <div
                    ref={videoHostRef}
                    aria-hidden="true"
                    className={`absolute inset-0 transition-opacity duration-150 ${attached && loadedSrc === source ? "opacity-100" : "opacity-0"}`}
                  />

                  <button
                    type="button"
                    onClick={onTap}
                    tabIndex={active ? 0 : -1}
                    aria-label={
                      waiting || needsTap || !soundOn ? `Ouvir ${title}` : paused ? `Continuar ${title}` : `Pausar ${title}`
                    }
                    className="absolute inset-0 grid touch-manipulation place-items-center outline-none select-none focus-visible:ring-4 focus-visible:ring-[#25D366] focus-visible:ring-inset sm:rounded-[2rem]"
                  >
                    {active && paused && !hint ? (
                      <span className="grid size-20 place-items-center rounded-full bg-black/45 backdrop-blur-sm">
                        <AnimatedIcon icon={PlayIcon} size={36} autoplay />
                      </span>
                    ) : null}
                    {hint ? (
                      <span className="absolute bottom-5 inline-flex items-center gap-2 rounded-full bg-black/65 px-4 py-2.5 text-sm font-semibold backdrop-blur-md">
                        <AnimatedIcon icon={VolumeOffIcon} size={18} autoplay />
                        {hint}
                      </span>
                    ) : null}
                  </button>

                  <span className="absolute inset-x-0 bottom-0 h-1 bg-white/20" aria-hidden="true">
                    <span ref={progressRef} className="block h-full w-full origin-left scale-x-0 bg-[#25D366]" />
                  </span>
                </div>

                {/* Nome, categoria, duração, envios, reações e a prévia dos comentários: embaixo do vídeo. */}
                <div className="absolute inset-x-0 top-full px-4 pt-4 pr-24 sm:px-1 sm:pr-0">
                  {sticker.creator ? <CreatorLine creator={sticker.creator} stickerId={sticker.id} /> : null}
                  <h2 className="line-clamp-2 text-lg leading-snug font-bold [text-shadow:0_1px_3px_rgb(0_0_0/0.5)]">{title}</h2>
                  {/* div, não p: os ícones animados das reações são <div>, e <div> dentro de <p> quebra a hidratação. */}
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-medium text-white/80">
                    {category && sticker.category ? (
                      <Link
                        href={tagPath(categoryTag(sticker.category), "figurinha")}
                        className="rounded-full bg-white/15 px-2.5 py-0.5 text-white outline-none hover:bg-white/25 focus-visible:ring-2 focus-visible:ring-white/60"
                      >
                        #{categoryTag(sticker.category)}
                      </Link>
                    ) : null}
                    <span className="tabular-nums">{formatClock(sticker.duration)}</span>
                    {sticker.sendCount ? (
                      <span className="tabular-nums">
                        ↗ {formatCount(sticker.sendCount)} {sticker.sendCount === 1 ? "envio" : "envios"}
                      </span>
                    ) : null}
                    <ReactionSummary sticker={sticker} />
                  </div>
                  <CommentPreview sticker={sticker} className="mt-2" />
                  {sticker.duration > WHATSAPP_STICKER_SECONDS + 0.05 ? (
                    <p className="mt-1 text-xs text-white/60">No WhatsApp vão os 5 segundos iniciais.</p>
                  ) : null}
                </div>
              </div>

              <div className="absolute right-3 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] sm:static sm:self-center">
                {near ? (
                  <StickerActions sticker={sticker} poster={poster} layout="rail" />
                ) : null}
              </div>
            </div>
          </>
        ) : null}
      </section>
    </FeedSpotProvider>
  )
}

function EndSlide({
  hasMore,
  failed,
  onRetry,
  onClose,
}: {
  hasMore: boolean
  failed: boolean
  onRetry: () => void
  onClose: () => void
}) {
  return (
    <section className="grid h-dvh snap-start snap-always place-items-center px-8 text-center" aria-label="Fim da lista">
      {hasMore ? (
        failed ? (
          <div className="grid justify-items-center gap-4">
            <p className="text-white/80">Não deu para carregar mais figurinhas.</p>
            <button type="button" onClick={onRetry} className={lightButton}>
              Tentar de novo
            </button>
          </div>
        ) : (
          <p className="text-white/70" aria-live="polite">Carregando mais figurinhas…</p>
        )
      ) : (
        <div className="grid justify-items-center gap-4">
          <Logo className="size-16" />
          <p className="text-xl font-bold">Você viu todas daqui.</p>
          <p className="max-w-xs text-sm text-white/70">Que tal criar a próxima? Vira figurinha com som em menos de um minuto.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/criar" className={lightButton}>
              Criar figurinha
            </Link>
            <button type="button" onClick={onClose} className={`${lightButton} !bg-white/15 !text-white`}>
              Voltar para a grade
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

function Chevron({ up = false }: { up?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-6 ${up ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
      <path d="m6 9 6 6 6-6" />
    </svg>
  )
}

// Som do feed: ligado uma vez, vale para todas as figurinhas (e nas próximas visitas) até a pessoa tirar o som.
const SOUND_KEY = "figsom:som"
const SOUND_EVENT = "figsom:som"

function readSound() {
  try {
    return localStorage.getItem(SOUND_KEY) === "1"
  } catch {
    return false
  }
}

export function setSessionSound(on: boolean) {
  // Chamado dentro do toque: aproveita para liberar os players das próximas figurinhas.
  if (on) unlockPooledVideos()
  try {
    if (on) localStorage.setItem(SOUND_KEY, "1")
    else localStorage.removeItem(SOUND_KEY)
  } catch {
    // Sem localStorage (modo privado antigo): vale só até recarregar.
    memorySound = on
  }
  window.dispatchEvent(new Event(SOUND_EVENT))
}

let memorySound = false

function subscribeSound(callback: () => void) {
  window.addEventListener(SOUND_EVENT, callback)
  return () => window.removeEventListener(SOUND_EVENT, callback)
}

function useSessionSound() {
  return useSyncExternalStore(subscribeSound, () => readSound() || memorySound, () => false)
}

/** Tocar sozinho é o normal; com economia de dados, rede 2G/3G ou "reduzir movimento", espera o toque. */
function useAutoplayAllowed() {
  return useSyncExternalStore(
    noSubscribe,
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false
      const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
      if (connection?.saveData) return false
      return !(connection?.effectiveType && /(^|-)2g$|^3g$/.test(connection.effectiveType))
    },
    () => true,
  )
}

function noSubscribe() {
  return () => undefined
}

const topButton =
  "pointer-events-auto grid size-11 touch-manipulation place-items-center rounded-full bg-black/35 text-white outline-none backdrop-blur-md transition-colors hover:bg-black/55 focus-visible:ring-4 focus-visible:ring-[#25D366]"

const arrowButton =
  "grid size-12 place-items-center rounded-full bg-white/12 text-white outline-none ring-1 ring-white/15 backdrop-blur-md transition-colors hover:bg-white/20 focus-visible:ring-4 focus-visible:ring-[#25D366] disabled:opacity-30"

const lightButton =
  "inline-flex h-12 items-center rounded-full bg-[#25D366] px-6 text-sm font-semibold text-[#103928] outline-none focus-visible:ring-4 focus-visible:ring-white/60"
