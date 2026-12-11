"use client"

import { memo, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type RefObject } from "react"
import { Check, Pause, Play, Volume2, VolumeX, ZoomIn } from "lucide-react"
import { formatZoom } from "@/components/editor/tool-panels"
import { clamp, computeCrop } from "@/lib/crop"

export type StagePosition = { zoom: number; x: number; y: number }

type Props = {
  src: string
  videoRef: RefObject<HTMLVideoElement | null>
  videoWidth: number
  videoHeight: number
  position: StagePosition
  muted: boolean
  /** Painel "Posição e zoom" aberto: mostra os cantos do quadro e tira tocar e som do caminho. */
  framing: boolean
  /** Bloqueia gestos e botões (exportando). */
  locked: boolean
  /** Cobertura sobre a prévia: andamento da exportação ou erro. */
  overlay: { status: string; progress: number | null; tone: "busy" | "error" } | null
  /** Aviso curto sobre a prévia, como "Toque no som para ouvir". */
  hint: string | null
  onPosition: (position: StagePosition) => void
  onToggleMuted: () => void
  onSoundBlocked: () => void
  onPlaying?: () => void
}

/** Distância, em pixels da tela, em que o arraste encaixa no meio do vídeo. */
const SNAP_PX = 10

/**
 * Prévia quadrada do editor. O quadro inteiro é a figurinha: em repouso não há marcador nenhum. Com o painel de
 * posição aberto aparecem quatro cantos na borda; durante o gesto, a grade de terços e um selo com o zoom (ou
 * "Centralizado" quando o arraste encaixa no meio). Pensada para celular fraco:
 * - o vídeo fica num tamanho fixo e só muda de `transform` (a GPU compõe, sem recalcular layout);
 * - arrastar e pinçar mexem direto no estilo, sem passar pelo React, e o resultado é gravado ao soltar;
 * - nada de vidro, desfoque ou filtro em cima do vídeo.
 */
export const PreviewStage = memo(function PreviewStage({
  src,
  videoRef,
  videoWidth,
  videoHeight,
  position,
  muted,
  framing,
  locked,
  overlay,
  hint,
  onPosition,
  onToggleMuted,
  onSoundBlocked,
  onPlaying,
}: Props) {
  const frameRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [gesturing, setGesturing] = useState(false)
  const zoomLabel = useRef<HTMLSpanElement>(null)
  const centeredLabel = useRef<HTMLSpanElement>(null)
  const live = useRef<StagePosition>(position)
  const gesture = useRef<{
    pointers: Map<number, { x: number; y: number }>
    drag: { x: number; y: number; cx: number; cy: number } | null
    pinch: { distance: number; zoom: number } | null
    moved: boolean
    centered: boolean
  }>({ pointers: new Map(), drag: null, pinch: null, moved: false, centered: false })
  const frame = useRef(0)

  const base = size / Math.max(1, Math.min(videoWidth, videoHeight))

  function transformFor(next: StagePosition) {
    const crop = computeCrop(videoWidth, videoHeight, next.zoom, next.x, next.y)
    const scale = size / Math.max(crop.size, 1)
    return `translate3d(${-crop.x * scale}px, ${-crop.y * scale}px, 0) scale(${scale / Math.max(base, 1e-6)})`
  }

  function paint() {
    frame.current = 0
    const video = videoRef.current
    if (video && size > 0) video.style.transform = transformFor(live.current)
    // O selo muda a cada quadro do gesto direto no DOM, sem renderizar o React.
    const centered = gesture.current.drag !== null && gesture.current.centered
    if (zoomLabel.current) {
      zoomLabel.current.hidden = centered
      const text = zoomLabel.current.lastChild
      if (text) text.textContent = formatZoom(Math.round(live.current.zoom * 10) / 10)
    }
    if (centeredLabel.current) centeredLabel.current.hidden = !centered
  }

  function schedule() {
    if (!frame.current) frame.current = requestAnimationFrame(paint)
  }

  // Fora de um gesto, a posição que vale é a do editor (painel Posição, toque duplo, vídeo novo).
  useLayoutEffect(() => {
    if (gesture.current.pointers.size === 0) live.current = position
  }, [position])

  useLayoutEffect(() => {
    const element = frameRef.current
    if (!element) return
    const observer = new ResizeObserver(() => setSize(element.clientWidth))
    observer.observe(element)
    setSize(element.clientWidth)
    return () => observer.disconnect()
  }, [])

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  useEffect(() => {
    const video = videoRef.current
    if (video) video.muted = muted
  }, [muted, videoRef])

  // Vídeo novo: tenta tocar com som. Se o navegador barrar, toca sem som e avisa.
  const soundBlocked = useEffectEvent(onSoundBlocked)
  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.playsInline = true
    video.setAttribute("playsinline", "")
    video.setAttribute("webkit-playsinline", "true")
    void video.play().catch(() => {
      if (video.muted) return
      video.muted = true
      soundBlocked()
      void video.play().catch(() => undefined)
    })
  }, [src, videoRef])

  function commit() {
    const crop = computeCrop(videoWidth, videoHeight, live.current.zoom, live.current.x, live.current.y)
    const next = { zoom: live.current.zoom, x: crop.x + crop.size / 2, y: crop.y + crop.size / 2 }
    live.current = next
    onPosition(next)
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (locked) return
    const state = gesture.current
    event.currentTarget.setPointerCapture(event.pointerId)
    state.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (state.pointers.size === 1) {
      state.moved = false
      state.drag = { x: event.clientX, y: event.clientY, cx: live.current.x, cy: live.current.y }
      if (videoRef.current) videoRef.current.style.willChange = "transform"
    }
    if (state.pointers.size === 2) {
      const [first, second] = [...state.pointers.values()]
      state.pinch = { distance: Math.hypot(first.x - second.x, first.y - second.y), zoom: live.current.zoom }
      state.drag = null
    }
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const state = gesture.current
    if (!state.pointers.has(event.pointerId)) return
    state.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (state.pointers.size >= 2 && state.pinch && state.pinch.distance > 0) {
      const [first, second] = [...state.pointers.values()]
      const distance = Math.hypot(first.x - second.x, first.y - second.y)
      live.current = { ...live.current, zoom: clamp(state.pinch.zoom * (distance / state.pinch.distance), 1, 3) }
      startGesture()
      return
    }
    if (!state.drag) return
    const crop = computeCrop(videoWidth, videoHeight, live.current.zoom, live.current.x, live.current.y)
    const scale = size / Math.max(crop.size, 1)
    const x = state.drag.cx - (event.clientX - state.drag.x) / scale
    const y = state.drag.cy - (event.clientY - state.drag.y) / scale
    // O centro fica dentro do vídeo; computeCrop corta o resto no limite.
    const half = crop.size / 2
    // Perto do meio, encaixa no meio (num eixo sem folga o centro já é o meio).
    const snap = SNAP_PX / scale
    const midX = videoWidth / 2
    const midY = videoHeight / 2
    const nextX = Math.abs(x - midX) < snap ? midX : clamp(x, half, videoWidth - half)
    const nextY = Math.abs(y - midY) < snap ? midY : clamp(y, half, videoHeight - half)
    live.current = { zoom: live.current.zoom, x: nextX, y: nextY }
    const centered = Math.abs(nextX - midX) < 0.5 && Math.abs(nextY - midY) < 0.5
    if (centered && !state.centered && state.moved) navigator.vibrate?.(8)
    state.centered = centered
    startGesture()
  }

  /** Primeiro movimento de verdade: um toque sem arrastar não mostra grade. */
  function startGesture() {
    const state = gesture.current
    if (!state.moved) {
      state.moved = true
      setGesturing(true)
    }
    schedule()
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    const state = gesture.current
    if (!state.pointers.delete(event.pointerId)) return
    if (state.pointers.size < 2) state.pinch = null
    if (state.pointers.size === 1) {
      const [rest] = [...state.pointers.values()]
      state.drag = { x: rest.x, y: rest.y, cx: live.current.x, cy: live.current.y }
    }
    if (state.pointers.size === 0) {
      state.drag = null
      if (videoRef.current) videoRef.current.style.willChange = ""
      state.centered = false
      if (state.moved) {
        commit()
        setGesturing(false)
      }
    }
  }

  function onDoubleClick() {
    if (locked) return
    live.current = { zoom: 1, x: videoWidth / 2, y: videoHeight / 2 }
    schedule()
    commit()
  }

  async function togglePlay() {
    const video = videoRef.current
    if (!video) return
    if (video.paused) {
      // Tocar é para ouvir: dar play numa prévia sem som já liga o som.
      if (video.muted) onToggleMuted()
      try {
        await video.play()
      } catch {
        setPlaying(false)
      }
      return
    }
    video.pause()
  }

  return (
    <div
      ref={frameRef}
      data-testid="crop-stage"
      className="relative aspect-square w-full touch-none overflow-hidden rounded-[1.75rem] bg-[#111B21] select-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={onDoubleClick}
    >
      <video
        ref={videoRef}
        src={src}
        playsInline
        autoPlay
        muted={muted}
        preload="auto"
        disablePictureInPicture
        className="absolute top-0 left-0 max-w-none origin-top-left"
        style={{
          width: videoWidth * base,
          height: videoHeight * base,
          transform: size > 0 ? transformFor(position) : undefined,
        }}
        onPlay={() => setPlaying(true)}
        onPlaying={onPlaying}
        onPause={() => setPlaying(false)}
      />
      {gesturing ? <ThirdsGrid /> : null}
      {framing || gesturing ? <FrameCorners /> : null}
      {gesturing ? (
        <p
          aria-hidden="true"
          className="pointer-events-none absolute top-4 left-1/2 flex -translate-x-1/2 items-center rounded-full bg-[#111B21]/80 px-3 py-1.5 text-xs font-bold whitespace-nowrap text-white"
        >
          <span ref={zoomLabel} data-testid="stage-zoom" className="flex items-center gap-1.5 [&[hidden]]:hidden">
            <ZoomIn size={14} strokeWidth={2.5} />
            {formatZoom(Math.round(position.zoom * 10) / 10)}
          </span>
          <span
            ref={centeredLabel}
            data-testid="stage-centered"
            hidden
            className="flex items-center gap-1.5 [&[hidden]]:hidden"
          >
            <Check size={14} strokeWidth={3} />
            Centralizado
          </span>
        </p>
      ) : hint ? (
        <p
          aria-live="polite"
          className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 rounded-full bg-[#111B21]/80 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-white"
        >
          {hint}
        </p>
      ) : null}
      {framing || gesturing ? null : (
        <>
          <StageButton
            label={playing ? "Pausar prévia" : "Tocar prévia"}
            className="bottom-4 left-4"
            disabled={locked}
            onClick={() => void togglePlay()}
          >
            {playing ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" className="translate-x-px" />}
          </StageButton>
          <StageButton
            label={muted ? "Ativar som" : "Silenciar prévia"}
            pressed={!muted}
            className="right-4 bottom-4"
            disabled={locked}
            onClick={onToggleMuted}
          >
            {muted ? <VolumeX size={22} /> : <Volume2 size={22} />}
          </StageButton>
        </>
      )}
      {overlay ? (
        <div
          className={`absolute inset-0 z-20 flex flex-col justify-end gap-3 p-5 text-white ${
            overlay.tone === "error" ? "bg-[#111B21]/80" : "bg-[#111B21]/70"
          }`}
          aria-live="polite"
          role={overlay.tone === "error" ? "alert" : undefined}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <p className="text-sm leading-snug font-semibold">{overlay.status}</p>
          {overlay.progress != null ? (
            <div className="h-2 overflow-hidden rounded-full bg-white/20">
              <div
                className="h-full origin-left rounded-full bg-[#25D366] transition-transform duration-300"
                style={{ transform: `scaleX(${Math.max(0.04, overlay.progress)})` }}
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
})

/** Grade de terços para compor durante o gesto. */
function ThirdsGrid() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <div className="absolute inset-y-0 left-1/3 w-px bg-white/45" />
      <div className="absolute inset-y-0 left-2/3 w-px bg-white/45" />
      <div className="absolute inset-x-0 top-1/3 h-px bg-white/45" />
      <div className="absolute inset-x-0 top-2/3 h-px bg-white/45" />
    </div>
  )
}

const CORNER = "pointer-events-none absolute size-10 border-white drop-shadow-[0_0_1px_rgba(17,27,33,0.6)]"

/** Quatro cantos encostados na borda: dizem "é isto que vai" sem cobrir o meio do vídeo. */
function FrameCorners() {
  return (
    <div aria-hidden="true" data-testid="frame-corners">
      <div className={`${CORNER} top-0.5 left-0.5 rounded-tl-[calc(1.75rem-2px)] border-t-[3px] border-l-[3px]`} />
      <div className={`${CORNER} top-0.5 right-0.5 rounded-tr-[calc(1.75rem-2px)] border-t-[3px] border-r-[3px]`} />
      <div className={`${CORNER} bottom-0.5 left-0.5 rounded-bl-[calc(1.75rem-2px)] border-b-[3px] border-l-[3px]`} />
      <div className={`${CORNER} right-0.5 bottom-0.5 rounded-br-[calc(1.75rem-2px)] border-r-[3px] border-b-[3px]`} />
    </div>
  )
}

function StageButton({
  label,
  pressed,
  className,
  disabled,
  onClick,
  children,
}: {
  label: string
  pressed?: boolean
  className: string
  disabled: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onClick={onClick}
      className={`absolute z-10 grid size-12 touch-manipulation place-items-center rounded-full bg-white text-[#111B21] shadow-md disabled:opacity-60 ${className}`}
    >
      {children}
    </button>
  )
}
