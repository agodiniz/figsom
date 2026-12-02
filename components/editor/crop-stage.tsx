"use client"

import { Glass } from "glisse"
import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { VolumeOffIcon, VolumeOnIcon, ZoomInIcon, ZoomOutIcon } from "@/components/icons/custom"
import { PauseIcon } from "@/components/icons/pause"
import { PlayIcon } from "@/components/icons/play"
import { Slider } from "@/components/ui/slider"
import { computeCrop, previewPlacement } from "@/lib/crop"

export function CropStage({
  src,
  videoRef,
  videoWidth,
  videoHeight,
  zoom,
  centerX,
  centerY,
  onPan,
  onZoom,
  onReset,
  muted,
  onToggleMuted,
  onSoundBlocked,
  busy = null,
  stageRef,
}: {
  src: string
  videoRef: RefObject<HTMLVideoElement | null>
  videoWidth: number
  videoHeight: number
  zoom: number
  centerX: number
  centerY: number
  onPan: (centerX: number, centerY: number) => void
  onZoom: (zoom: number) => void
  onReset: () => void
  muted: boolean
  onToggleMuted: () => void
  /** O navegador não deixou começar com som: a prévia segue sem som e o botão avisa. */
  onSoundBlocked: () => void
  /** Exportando: cobre a prévia com o andamento. */
  busy?: { status: string; progress: number } | null
  stageRef?: RefObject<HTMLDivElement | null>
}) {
  const frameRef = useRef<HTMLDivElement>(null)
  const [container, setContainer] = useState(320)
  const [playing, setPlaying] = useState(false)
  const drag = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ distance: number; zoom: number } | null>(null)
  const crop = computeCrop(videoWidth, videoHeight, zoom, centerX, centerY)
  const place = previewPlacement(videoWidth, videoHeight, crop, container || 1)

  useEffect(() => {
    const element = frameRef.current
    if (!element) return
    const observer = new ResizeObserver(() => setContainer(element.clientWidth))
    observer.observe(element)
    setContainer(element.clientWidth)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const video = videoRef.current
    if (video) video.muted = muted
  }, [muted, videoRef])

  // Vídeo novo: tenta tocar com som. Se o navegador barrar, toca sem som e o botão de som fica à mão.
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

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointers.current.size === 1) {
      drag.current = { x: event.clientX, y: event.clientY, cx: centerX, cy: centerY }
    }
    if (pointers.current.size === 2) {
      const [first, second] = [...pointers.current.values()]
      pinch.current = {
        distance: Math.hypot(first.x - second.x, first.y - second.y),
        zoom,
      }
    }
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId)) return
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointers.current.size >= 2 && pinch.current && pinch.current.distance > 0) {
      const [first, second] = [...pointers.current.values()]
      const distance = Math.hypot(first.x - second.x, first.y - second.y)
      onZoom(pinch.current.zoom * (distance / pinch.current.distance))
      return
    }
    if (!drag.current) return
    const scale = container / crop.size
    onPan(
      drag.current.cx - (event.clientX - drag.current.x) / scale,
      drag.current.cy - (event.clientY - drag.current.y) / scale,
    )
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    pointers.current.delete(event.pointerId)
    if (pointers.current.size < 2) pinch.current = null
    if (pointers.current.size === 0) drag.current = null
  }

  async function toggle() {
    const video = videoRef.current
    if (!video) return
    if (video.paused) {
      // Tocar é para ouvir: dar play numa prévia sem som já liga o som.
      if (video.muted) {
        onToggleMuted()
        return
      }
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
    <div ref={stageRef} className="mx-auto w-full max-w-[440px] scroll-mt-20">
      <div
        ref={frameRef}
        data-testid="crop-stage"
        className="relative aspect-square w-full touch-none overflow-hidden rounded-[1.75rem] bg-[#111B21] shadow-[0_24px_50px_-28px_rgba(17,27,33,0.75)] ring-1 ring-black/10"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={onReset}
      >
        <video
          ref={videoRef}
          data-glisse-backdrop=""
          src={src}
          playsInline
          autoPlay
          muted={muted}
          preload="auto"
          className="absolute max-w-none"
          style={{
            width: place.width,
            height: place.height,
            left: place.left,
            top: place.top,
          }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        />
        <div className="pointer-events-none absolute inset-3 rounded-[1.2rem] ring-2 ring-white/85" />
        <Glass
          interactive
          onPointerDown={(event) => event.stopPropagation()}
          className="z-10 size-12"
          style={{ position: "absolute", bottom: 16, left: 16, borderRadius: "50%" }}
        >
          <button
            type="button"
            onClick={toggle}
            aria-label={playing ? "Pausar prévia" : "Tocar prévia"}
            className="grid size-full place-items-center rounded-full text-[#111B21]"
          >
            <AnimatedIcon key={String(playing)} icon={playing ? PauseIcon : PlayIcon} className={playing ? undefined : "translate-x-px"} />
          </button>
        </Glass>
        <Glass
          interactive
          onPointerDown={(event) => event.stopPropagation()}
          className="z-10 size-12"
          style={{ position: "absolute", bottom: 16, right: 16, borderRadius: "50%" }}
        >
          <button
            type="button"
            onClick={onToggleMuted}
            aria-label={muted ? "Ativar som" : "Silenciar prévia"}
            aria-pressed={!muted}
            className="grid size-full place-items-center rounded-full text-[#111B21]"
          >
            <AnimatedIcon key={String(muted)} icon={muted ? VolumeOffIcon : VolumeOnIcon} autoplay />
          </button>
        </Glass>
        {busy ? (
          <div
            className="absolute inset-0 z-20 flex flex-col justify-end gap-3 bg-[#111B21]/70 p-5 text-white backdrop-blur-[2px]"
            aria-live="polite"
            onPointerDown={(event) => event.stopPropagation()}
          >
            <p className="text-sm leading-snug font-semibold">{busy.status}</p>
            <div className="h-2 overflow-hidden rounded-full bg-white/20">
              <div
                className="h-full rounded-full bg-[#25D366] transition-[width] duration-300"
                style={{ width: `${Math.max(4, Math.round(busy.progress * 100))}%` }}
              />
            </div>
          </div>
        ) : null}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button
          type="button"
          onClick={() => onZoom(zoom - 0.25)}
          disabled={zoom <= 1}
          aria-label="Afastar"
          className="grid size-9 shrink-0 place-items-center rounded-full text-[#111B21]/70 transition-colors hover:bg-[#111B21]/5 disabled:opacity-35"
        >
          <AnimatedIcon icon={ZoomOutIcon} />
        </button>
        <Slider
          id="zoom"
          aria-label="Zoom"
          min={1}
          max={3}
          step={0.01}
          value={[zoom]}
          onValueChange={(value) => onZoom(value[0] ?? 1)}
          className="flex-1"
        />
        <button
          type="button"
          onClick={() => onZoom(zoom + 0.25)}
          disabled={zoom >= 3}
          aria-label="Aproximar"
          className="grid size-9 shrink-0 place-items-center rounded-full text-[#111B21]/70 transition-colors hover:bg-[#111B21]/5 disabled:opacity-35"
        >
          <AnimatedIcon icon={ZoomInIcon} />
        </button>
        <span className="w-9 shrink-0 text-right text-sm text-[#111B21]/60 tabular-nums">
          {zoom.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}×
        </span>
      </div>
      <p className="mt-1 text-center text-sm text-[#111B21]/65">Arraste para posicionar. Belisca para chegar mais perto.</p>
    </div>
  )
}
