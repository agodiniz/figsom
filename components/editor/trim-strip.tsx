"use client"

import { memo, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react"
import type { StripFrame } from "@/components/editor/strip-frames"
import { formatSeconds } from "@/lib/format"
import {
  KEYBOARD_STEP_SECONDS,
  moveHandle,
  pixelsPerSecond,
  rangeLabel,
  rubberBand,
  scrollTrim,
  type TrimState,
} from "@/lib/trim"

/** Espaço de cada lado entre a moldura e a borda da tela. */
const MARGIN = 20

type Mode = "scroll" | "start" | "end"

type Props = {
  duration: number
  speed: number
  trim: TrimState
  frames: StripFrame[]
  videoRef: RefObject<HTMLVideoElement | null>
  disabled: boolean
  /** O editor chama a cada quadro tocado para mover a agulha, sem renderizar nada. */
  playheadRef: RefObject<((time: number) => void) | null>
  /** Enquanto arrasta, o laço da prévia não pode voltar para o início. */
  onScrub: (active: boolean) => void
  onCommit: (trim: TrimState) => void
}

/**
 * Tira de corte do editor v4. A moldura verde fica parada e vale 5 s de figurinha; arrastar move os quadros por baixo
 * dela, as alças encurtam o recorte. Durante o gesto nada passa pelo React: posições por `transform`, textos por
 * `textContent`, uma busca no vídeo por vez. O trecho só é gravado ao soltar (ou quando a inércia termina).
 */
export const TrimStrip = memo(function TrimStrip({
  duration,
  speed,
  trim,
  frames,
  videoRef,
  disabled,
  playheadRef,
  onScrub,
  onCommit,
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null)
  const filmRef = useRef<HTMLDivElement>(null)
  const windowRef = useRef<HTMLDivElement>(null)
  const leftDimRef = useRef<HTMLDivElement>(null)
  const rightDimRef = useRef<HTMLDivElement>(null)
  const playheadElRef = useRef<HTMLSpanElement>(null)
  const hintRef = useRef<HTMLSpanElement>(null)
  const lengthRef = useRef<HTMLSpanElement>(null)
  const startLabelRef = useRef<HTMLSpanElement>(null)
  const endLabelRef = useRef<HTMLSpanElement>(null)
  const [width, setWidth] = useState(0)
  const live = useRef<TrimState>(trim)
  const active = useRef<{
    mode: Mode
    pointer: number
    x0: number
    from: TrimState
    lastX: number
    lastT: number
    velocity: number
    overflowPx: number
    wasPlaying: boolean
  } | null>(null)
  const inertia = useRef(0)
  const seeker = useRef<{ busy: boolean; next: number | null }>({ busy: false, next: null })

  const frameWidth = Math.max(1, width - MARGIN * 2)
  const pps = pixelsPerSecond(frameWidth, speed)

  useLayoutEffect(() => {
    const element = rootRef.current
    if (!element) return
    const observer = new ResizeObserver(() => setWidth(element.clientWidth))
    observer.observe(element)
    setWidth(element.clientWidth)
    return () => observer.disconnect()
  }, [])

  // Fora de um gesto, vale o trecho do editor.
  useLayoutEffect(() => {
    if (!active.current && !inertia.current) {
      live.current = trim
      paint(trim, 0)
    }
  })

  useEffect(() => {
    playheadRef.current = (time: number) => {
      const element = playheadElRef.current
      if (!element) return
      const state = live.current
      const visible = !active.current && time >= state.start - 0.05 && time <= state.end + 0.05
      element.style.opacity = visible ? "1" : "0"
      element.style.transform = `translate3d(${MARGIN + (time - state.view) * pps}px,0,0)`
    }
    return () => {
      playheadRef.current = null
    }
  }, [playheadRef, pps])

  useEffect(() => () => cancelAnimationFrame(inertia.current), [])

  function paint(state: TrimState, rubber: number) {
    const left = MARGIN + (state.start - state.view) * pps
    const right = MARGIN + (state.end - state.view) * pps
    if (filmRef.current) {
      filmRef.current.style.transform = `translate3d(${MARGIN - state.view * pps + rubber}px,0,0)`
    }
    if (windowRef.current) {
      windowRef.current.style.transform = `translate3d(${left}px,0,0)`
      windowRef.current.style.width = `${Math.max(0, right - left)}px`
    }
    if (leftDimRef.current) leftDimRef.current.style.transform = `translate3d(${left - width}px,0,0)`
    if (rightDimRef.current) rightDimRef.current.style.transform = `translate3d(${right}px,0,0)`
    if (lengthRef.current) lengthRef.current.textContent = `${formatSeconds(state.end - state.start)} de ${formatSeconds(duration)}`
    if (startLabelRef.current) startLabelRef.current.textContent = formatSeconds(state.start)
    if (endLabelRef.current) endLabelRef.current.textContent = formatSeconds(state.end)
    if (hintRef.current) hintRef.current.textContent = rangeLabel(state.start, state.end)
  }

  /** Uma busca por vez: enquanto o vídeo não termina a anterior, guarda só o último tempo pedido. */
  function seek(time: number, exact = false) {
    const video = videoRef.current
    if (!video) return
    const state = seeker.current
    if (state.busy && !exact) {
      state.next = time
      return
    }
    state.busy = true
    state.next = null
    const done = () => {
      video.removeEventListener("seeked", done)
      state.busy = false
      if (state.next != null) seek(state.next)
    }
    video.addEventListener("seeked", done)
    if (!exact && typeof video.fastSeek === "function") video.fastSeek(time)
    else video.currentTime = time
  }

  function begin(event: React.PointerEvent<HTMLElement>, mode: Mode) {
    if (disabled || active.current) return
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    cancelAnimationFrame(inertia.current)
    inertia.current = 0
    const video = videoRef.current
    const wasPlaying = Boolean(video && !video.paused)
    video?.pause()
    active.current = {
      mode,
      pointer: event.pointerId,
      x0: event.clientX,
      from: live.current,
      lastX: event.clientX,
      lastT: event.timeStamp,
      velocity: 0,
      overflowPx: 0,
      wasPlaying,
    }
    onScrub(true)
    if (hintRef.current) hintRef.current.style.opacity = "1"
    if (playheadElRef.current) playheadElRef.current.style.opacity = "0"
    if (filmRef.current) filmRef.current.style.transition = ""
  }

  function move(event: React.PointerEvent<HTMLElement>) {
    const gesture = active.current
    if (!gesture || gesture.pointer !== event.pointerId) return
    const dt = Math.max(1, event.timeStamp - gesture.lastT)
    gesture.velocity = 0.8 * ((event.clientX - gesture.lastX) / dt) + 0.2 * gesture.velocity
    gesture.lastX = event.clientX
    gesture.lastT = event.timeStamp
    if (gesture.mode === "scroll") {
      const { state, overflow } = scrollTrim(gesture.from, -(event.clientX - gesture.x0) / pps, duration)
      gesture.overflowPx = rubberBand(-overflow * pps)
      live.current = state
      paint(state, gesture.overflowPx)
      seek(state.start)
      return
    }
    const rect = rootRef.current?.getBoundingClientRect()
    if (!rect) return
    const time = live.current.view + (event.clientX - rect.left - MARGIN) / pps
    const state = moveHandle(live.current, gesture.mode, time, speed, duration)
    live.current = state
    paint(state, 0)
    seek(gesture.mode === "start" ? state.start : state.end)
  }

  function end(event: React.PointerEvent<HTMLElement>) {
    const gesture = active.current
    if (!gesture || gesture.pointer !== event.pointerId) return
    active.current = null
    if (gesture.mode === "scroll" && gesture.overflowPx !== 0) {
      // Volta do elástico.
      if (filmRef.current) filmRef.current.style.transition = "transform 220ms cubic-bezier(.2,.8,.2,1)"
      paint(live.current, 0)
      finish(gesture.wasPlaying)
      return
    }
    if (gesture.mode === "scroll" && Math.abs(gesture.velocity) > 0.25) {
      glide(gesture.velocity, gesture.wasPlaying)
      return
    }
    finish(gesture.wasPlaying)
  }

  /** Inércia ao soltar a tira: desacelera e para nas pontas do vídeo. */
  function glide(initial: number, wasPlaying: boolean) {
    let velocity = initial
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(32, now - last)
      last = now
      const { state, overflow } = scrollTrim(live.current, -(velocity * dt) / pps, duration)
      live.current = state
      paint(state, 0)
      seek(state.start)
      velocity *= Math.pow(0.94, dt / 16)
      if (overflow !== 0 || Math.abs(velocity) < 0.02) {
        inertia.current = 0
        finish(wasPlaying)
        return
      }
      inertia.current = requestAnimationFrame(step)
    }
    inertia.current = requestAnimationFrame(step)
  }

  function finish(wasPlaying: boolean) {
    const state = live.current
    if (hintRef.current) hintRef.current.style.opacity = "0"
    seeker.current.next = null
    seek(state.start, true)
    onScrub(false)
    onCommit(state)
    const video = videoRef.current
    if (video && wasPlaying) void video.play().catch(() => undefined)
  }

  function keyScroll(event: React.KeyboardEvent<HTMLElement>) {
    if (disabled) return
    const delta = event.key === "ArrowLeft" ? -KEYBOARD_STEP_SECONDS : event.key === "ArrowRight" ? KEYBOARD_STEP_SECONDS : 0
    if (!delta) return
    event.preventDefault()
    const { state } = scrollTrim(live.current, delta, duration)
    live.current = state
    paint(state, 0)
    seek(state.start, true)
    onCommit(state)
  }

  function keyHandle(event: React.KeyboardEvent<HTMLElement>, edge: "start" | "end") {
    if (disabled) return
    const delta = event.key === "ArrowLeft" ? -KEYBOARD_STEP_SECONDS : event.key === "ArrowRight" ? KEYBOARD_STEP_SECONDS : 0
    if (!delta) return
    event.preventDefault()
    event.stopPropagation()
    const current = edge === "start" ? live.current.start : live.current.end
    const state = moveHandle(live.current, edge, current + delta, speed, duration)
    live.current = state
    paint(state, 0)
    seek(edge === "start" ? state.start : state.end, true)
    onCommit(state)
  }

  const left = MARGIN + (trim.start - trim.view) * pps
  const right = MARGIN + (trim.end - trim.view) * pps

  return (
    <div className={disabled ? "pointer-events-none opacity-70" : undefined}>
      <div className="mb-2 flex items-center justify-between gap-3 text-sm">
        <span className="font-bold">Trecho</span>
        <span ref={lengthRef} className="text-[#111B21]/65 tabular-nums">
          {formatSeconds(trim.end - trim.start)} de {formatSeconds(duration)}
        </span>
      </div>
      <div
        ref={rootRef}
        data-testid="trim-bar"
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label="Trecho do vídeo"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration * 10) / 10}
        aria-valuenow={Math.round(trim.start * 10) / 10}
        aria-valuetext={rangeLabel(trim.start, trim.end)}
        className="relative -mx-4 h-16 touch-none overflow-hidden outline-none select-none focus-visible:ring-2 focus-visible:ring-[#008069]"
        onPointerDown={(event) => begin(event, "scroll")}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onKeyDown={keyScroll}
      >
        <div
          ref={filmRef}
          className="absolute inset-y-1 left-0 flex overflow-hidden rounded-xl bg-[#111B21] will-change-transform"
          style={{ width: duration * pps, transform: `translate3d(${MARGIN - trim.view * pps}px,0,0)` }}
        >
          {frames.map((frame, index) =>
            frame.url ? (
              // Quadros locais do próprio vídeo da pessoa.
              // eslint-disable-next-line @next/next/no-img-element
              <img key={index} src={frame.url} alt="" draggable={false} className="h-full min-w-0 flex-1 object-cover" />
            ) : (
              <span key={index} className="h-full min-w-0 flex-1 border-r border-white/5 bg-white/10" />
            ),
          )}
        </div>
        <div
          ref={leftDimRef}
          className="pointer-events-none absolute inset-y-0 left-0 w-full bg-[#FCF5EB]/70"
          style={{ transform: `translate3d(${left - width}px,0,0)` }}
        />
        <div
          ref={rightDimRef}
          className="pointer-events-none absolute inset-y-0 left-0 w-full bg-[#FCF5EB]/70"
          style={{ transform: `translate3d(${right}px,0,0)` }}
        />
        <span
          ref={playheadElRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-1 left-0 w-0.5 rounded-full bg-white opacity-0 shadow"
        />
        <div
          ref={windowRef}
          className="pointer-events-none absolute inset-y-0 left-0 rounded-xl border-[3px] border-[#25D366]"
          style={{ transform: `translate3d(${left}px,0,0)`, width: Math.max(0, right - left) }}
        >
          <span
            ref={hintRef}
            aria-hidden="true"
            className="absolute -top-0.5 left-1/2 -translate-x-1/2 -translate-y-full rounded-full bg-[#111B21] px-2 py-0.5 text-[11px] font-bold whitespace-nowrap text-white opacity-0 transition-opacity"
          />
          <Handle
            label="Início do recorte"
            side="start"
            disabled={disabled}
            onPointerDown={(event) => begin(event, "start")}
            onPointerMove={move}
            onPointerUp={end}
            onKeyDown={(event) => keyHandle(event, "start")}
          />
          <Handle
            label="Fim do recorte"
            side="end"
            disabled={disabled}
            onPointerDown={(event) => begin(event, "end")}
            onPointerMove={move}
            onPointerUp={end}
            onKeyDown={(event) => keyHandle(event, "end")}
          />
        </div>
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-[#111B21]/55 tabular-nums">
        <span ref={startLabelRef}>{formatSeconds(trim.start)}</span>
        <span>Recorte máximo: 5 segundos</span>
        <span ref={endLabelRef}>{formatSeconds(trim.end)}</span>
      </div>
    </div>
  )
})

function Handle({
  label,
  side,
  disabled,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onKeyDown,
}: {
  label: string
  side: "start" | "end"
  disabled: boolean
  onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => void
  onPointerMove: (event: React.PointerEvent<HTMLButtonElement>) => void
  onPointerUp: (event: React.PointerEvent<HTMLButtonElement>) => void
  onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
      className={`pointer-events-auto absolute inset-y-0 grid w-11 cursor-ew-resize touch-none place-items-center outline-none focus-visible:ring-2 focus-visible:ring-[#008069] ${
        side === "start" ? "-left-[25px]" : "-right-[25px]"
      }`}
    >
      <span className="grid h-full w-3.5 place-items-center rounded-md bg-[#25D366]">
        <span className="h-5 w-0.5 rounded-full bg-[#103928]/60" />
      </span>
    </button>
  )
}
