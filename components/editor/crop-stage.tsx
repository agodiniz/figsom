"use client"

import { useEffect, useRef, useState, type RefObject } from "react"
import { Pause, Play, Volume2, VolumeX } from "lucide-react"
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
    if (!video) return
    video.playsInline = true
    video.muted = muted
    video.setAttribute("playsinline", "")
    video.setAttribute("webkit-playsinline", "true")
    if (muted) void video.play().catch(() => undefined)
  }, [muted, src, videoRef])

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
    <div className="mx-auto w-full max-w-[440px]">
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
        <button
          type="button"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={toggle}
          aria-label={playing ? "Pausar prévia" : "Tocar prévia"}
          className="absolute bottom-4 left-4 z-10 grid size-12 place-items-center rounded-full bg-white text-[#111B21] shadow-md"
        >
          {playing ? <Pause className="size-5" /> : <Play className="size-5 translate-x-px" />}
        </button>
        <button
          type="button"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={onToggleMuted}
          aria-label={muted ? "Ativar som" : "Silenciar prévia"}
          aria-pressed={!muted}
          className="absolute right-4 bottom-4 z-10 grid size-12 place-items-center rounded-full bg-white text-[#111B21] shadow-md"
        >
          {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
        </button>
      </div>
      <p className="mt-3 text-center text-sm text-[#111B21]/65">
        Arraste para posicionar. Belisca ou usa o zoom para chegar mais perto.
      </p>
    </div>
  )
}
