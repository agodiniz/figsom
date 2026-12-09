"use client"

import { useEffect, useRef, useState } from "react"
import { MIN_DURATION_SECONDS } from "@/lib/constants"
import { clamp } from "@/lib/crop"
import { formatSeconds } from "@/lib/format"

type DragMode = "start" | "end" | "range"

export function TrimBar({
  src,
  duration,
  start,
  end,
  current,
  maxSelection,
  speed = 1,
  onChange,
  enableFrames = true,
}: {
  src: string
  duration: number
  start: number
  end: number
  current: number
  /** Quanto do vídeo original dá para escolher: 5s do WhatsApp vezes a velocidade. */
  maxSelection: number
  /** Velocidade da figurinha: o contador mostra quanto ela vai durar depois de acelerada. */
  speed?: number
  onChange: (start: number, end: number) => void
  enableFrames?: boolean
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const filmRef = useRef<HTMLVideoElement>(null)
  const [frames, setFrames] = useState<string[]>([])
  const minSpan = Math.min(MIN_DURATION_SECONDS * speed, duration)
  const maxSpan = Math.min(maxSelection, duration)

  useEffect(() => {
    if (!enableFrames) return
    const video = filmRef.current
    if (!video) return
    let cancelled = false
    const canvas = document.createElement("canvas")
    canvas.width = 48
    canvas.height = 48
    const context = canvas.getContext("2d")

    const capture = async () => {
      if (!context || !Number.isFinite(video.duration) || video.duration <= 0) return
      const next: string[] = []
      for (let index = 0; index < 8; index += 1) {
        if (cancelled) return
        const time = Math.min(video.duration - 0.05, (video.duration * (index + 0.5)) / 8)
        await seek(video, Math.max(0, time))
        const side = Math.min(video.videoWidth, video.videoHeight)
        const sx = (video.videoWidth - side) / 2
        const sy = (video.videoHeight - side) / 2
        context.drawImage(video, sx, sy, side, side, 0, 0, 48, 48)
        next.push(canvas.toDataURL("image/jpeg", 0.7))
      }
      if (!cancelled) setFrames(next)
    }

    const onReady = () => {
      void capture()
    }
    if (video.readyState >= 1) onReady()
    else video.addEventListener("loadeddata", onReady, { once: true })
    return () => {
      cancelled = true
      video.removeEventListener("loadeddata", onReady)
    }
  }, [enableFrames, src])

  function timeAt(clientX: number) {
    const rect = trackRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0) return 0
    return clamp((clientX - rect.left) / rect.width, 0, 1) * duration
  }

  function apply(mode: DragMode, time: number, origin?: { start: number; end: number; time: number }) {
    if (mode === "start") {
      let next = clamp(time, 0, end - minSpan)
      if (end - next > maxSpan) next = end - maxSpan
      onChange(next, end)
      return
    }
    if (mode === "end") {
      let next = clamp(time, start + minSpan, duration)
      if (next - start > maxSpan) next = start + maxSpan
      onChange(start, next)
      return
    }
    if (!origin) return
    const span = origin.end - origin.start
    const nextStart = clamp(origin.start + (time - origin.time), 0, duration - span)
    onChange(nextStart, nextStart + span)
  }

  function begin(event: React.PointerEvent<HTMLElement>, mode: DragMode) {
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    const origin = { start, end, time: timeAt(event.clientX) }
    const move = (pointer: PointerEvent) => apply(mode, timeAt(pointer.clientX), origin)
    const up = () => {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
  }

  function nudge(edge: "start" | "end", delta: number) {
    apply(edge, (edge === "start" ? start : end) + delta)
  }

  const startPct = (start / duration) * 100
  const endPct = (end / duration) * 100
  const playPct = (clamp(current, 0, duration) / duration) * 100

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3 text-sm">
        <span className="font-medium">Trecho</span>
        <span className="text-[#111B21]/65">
          {formatSeconds((end - start) / speed)} de {formatSeconds(maxSpan / speed)}
        </span>
      </div>
      <div ref={trackRef} data-testid="trim-bar" className="relative h-16 touch-none">
        {enableFrames ? (
          <video ref={filmRef} src={src} muted playsInline preload="metadata" className="pointer-events-none fixed -left-[9999px] h-px w-px" />
        ) : null}
        <div className="absolute inset-0 flex overflow-hidden rounded-2xl bg-[#111B21]">
          {frames.length > 0
            ? frames.map((frame, index) => (
                // Filmstrip frames are local data URLs from the user's own video.
                // eslint-disable-next-line @next/next/no-img-element
                <img key={index} src={frame} alt="" className="h-full flex-1 object-cover" />
              ))
            : Array.from({ length: 8 }, (_, index) => (
                <span key={index} className="h-full flex-1 bg-white/10" />
              ))}
        </div>
        <div className="absolute inset-y-0 left-0 bg-black/55" style={{ width: `${startPct}%` }} />
        <div className="absolute inset-y-0 right-0 bg-black/55" style={{ width: `${100 - endPct}%` }} />
        <div
          className="absolute inset-y-0 cursor-grab border-y-2 border-[#25D366] active:cursor-grabbing"
          style={{ left: `${startPct}%`, width: `${Math.max(endPct - startPct, 0)}%` }}
          onPointerDown={(event) => begin(event, "range")}
        />
        <button
          type="button"
          aria-label="Início do trecho"
          className="absolute inset-y-0 z-10 w-11 -translate-x-1/2 cursor-ew-resize"
          style={{ left: `${startPct}%` }}
          onPointerDown={(event) => begin(event, "start")}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") nudge("start", -0.1)
            if (event.key === "ArrowRight") nudge("start", 0.1)
          }}
        >
          <span className="mx-auto block h-full w-1.5 rounded-full bg-white shadow" />
        </button>
        <button
          type="button"
          aria-label="Fim do trecho"
          className="absolute inset-y-0 z-10 w-11 -translate-x-1/2 cursor-ew-resize"
          style={{ left: `${endPct}%` }}
          onPointerDown={(event) => begin(event, "end")}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") nudge("end", -0.1)
            if (event.key === "ArrowRight") nudge("end", 0.1)
          }}
        >
          <span className="mx-auto block h-full w-1.5 rounded-full bg-white shadow" />
        </button>
        <span
          className="pointer-events-none absolute inset-y-0 z-20 w-0.5 bg-[#25D366]"
          style={{ left: `${playPct}%` }}
        />
      </div>
      <div className="mt-2 flex justify-between text-xs text-[#111B21]/55">
        <span>{formatSeconds(start)}</span>
        <span>Máximo de 5 segundos</span>
        <span>{formatSeconds(end)}</span>
      </div>
    </div>
  )
}

function seek(video: HTMLVideoElement, time: number) {
  return new Promise<void>((resolve) => {
    const done = () => {
      video.removeEventListener("seeked", done)
      resolve()
    }
    video.addEventListener("seeked", done)
    video.currentTime = time
  })
}
