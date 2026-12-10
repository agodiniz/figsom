"use client"

import { Check, Gauge, ImageIcon, Minus, Move, Plus, Upload, Volume2, VolumeX, X } from "lucide-react"
import { memo, useRef, useState, type ReactNode, type RefObject } from "react"
import type { StripFrame } from "@/components/editor/strip-frames"
import { formatSeconds } from "@/lib/format"
import { formatSpeed, SPEEDS } from "@/lib/speed"
import { clampCover, maxSpan } from "@/lib/trim"

export type Tool = "speed" | "position" | "cover"

/** Barra das ferramentas do passo 1. Som não abre painel: liga e desliga na hora. */
export const ToolBar = memo(function ToolBar({
  speed,
  zoom,
  muted,
  hasCover,
  disabled,
  onOpen,
  onToggleMuted,
}: {
  speed: number
  zoom: number
  muted: boolean
  hasCover: boolean
  disabled: boolean
  onOpen: (tool: Tool) => void
  onToggleMuted: () => void
}) {
  return (
    <div role="toolbar" aria-label="Ferramentas" className="grid grid-cols-4 gap-1">
      <ToolButton label="Velocidade" badge={speed !== 1 ? formatSpeed(speed) : null} disabled={disabled} onClick={() => onOpen("speed")}>
        <Gauge size={22} />
      </ToolButton>
      <ToolButton label="Posição" badge={zoom > 1.001 ? formatZoom(zoom) : null} disabled={disabled} onClick={() => onOpen("position")}>
        <Move size={22} />
      </ToolButton>
      <ToolButton label="Som" pressed={!muted} disabled={disabled} onClick={onToggleMuted}>
        {muted ? <VolumeX size={22} /> : <Volume2 size={22} />}
      </ToolButton>
      <ToolButton label="Capa" badge={hasCover ? "✓" : null} disabled={disabled} onClick={() => onOpen("cover")}>
        <ImageIcon size={22} />
      </ToolButton>
    </div>
  )
})

function ToolButton({
  label,
  badge,
  pressed,
  disabled,
  onClick,
  children,
}: {
  label: string
  badge?: string | null
  pressed?: boolean
  disabled: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className="relative flex min-h-16 touch-manipulation flex-col items-center justify-center gap-1 rounded-2xl text-xs font-semibold text-[#111B21] transition-colors active:bg-[#111B21]/5 disabled:opacity-40"
    >
      <span className="grid size-10 place-items-center rounded-full bg-white shadow-[0_1px_0_rgba(17,27,33,0.08)] ring-1 ring-[#111B21]/10">
        {children}
      </span>
      {label}
      {badge ? (
        <span className="absolute top-0.5 right-2 rounded-full bg-[#25D366] px-1.5 text-[10px] leading-4 font-bold text-[#111B21]">
          {badge}
        </span>
      ) : null}
    </button>
  )
}

export function formatZoom(zoom: number) {
  return `${zoom.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}×`
}

/** Painel de baixo com ✕ (descarta a mudança) e ✓ (confirma). Abre com transform, sem desfoque. */
export function ToolSheet({
  title,
  onCancel,
  onConfirm,
  children,
}: {
  title: string
  onCancel: () => void
  onConfirm: () => void
  children: ReactNode
}) {
  return (
    <section
      role="dialog"
      aria-label={title}
      className="animate-in slide-in-from-bottom-6 fade-in rounded-t-[1.75rem] bg-white px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-12px_30px_-18px_rgba(17,27,33,0.45)] duration-200"
      onKeyDown={(event) => {
        if (event.key === "Escape") onCancel()
      }}
    >
      <div className="mx-auto max-w-[480px]">
      <header className="flex items-center justify-between">
        <button
          type="button"
          aria-label="Descartar mudança"
          onClick={onCancel}
          className="grid size-11 touch-manipulation place-items-center rounded-full text-[#111B21]/70 active:bg-[#111B21]/5"
        >
          <X size={22} />
        </button>
        <h2 className="text-base font-extrabold">{title}</h2>
        <button
          type="button"
          aria-label="Confirmar"
          onClick={onConfirm}
          className="grid size-11 touch-manipulation place-items-center rounded-full bg-[#25D366] text-[#111B21]"
        >
          <Check size={22} strokeWidth={2.5} />
        </button>
      </header>
      <div className="mt-2">{children}</div>
      </div>
    </section>
  )
}

export function SpeedPanel({
  value,
  duration,
  onChange,
}: {
  value: number
  duration: number
  onChange: (speed: number) => void
}) {
  return (
    <div>
      <div className="grid grid-cols-5 gap-2" data-testid="speed-picker">
        {SPEEDS.map((option) => {
          const selected = value === option
          return (
            <button
              key={option}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option)}
              className={`h-11 touch-manipulation rounded-full text-sm font-bold transition-colors ${
                selected ? "bg-[#25D366] text-[#111B21]" : "bg-white text-[#111B21] ring-1 ring-[#111B21]/15"
              }`}
            >
              {formatSpeed(option)}
            </button>
          )
        })}
      </div>
      <p className="mt-3 text-sm leading-relaxed text-[#111B21]/65">
        {value === 1
          ? "Na 1x a figurinha toca no tempo do vídeo. Acelerar cabe mais do vídeo nos 5 segundos do WhatsApp."
          : `A ${formatSpeed(value)} cabe mais do vídeo nos 5 segundos que o WhatsApp toca: dá para escolher até ${formatSeconds(
              Math.min(maxSpan(value, duration), duration),
            )}.`}
      </p>
    </div>
  )
}

export function PositionPanel({ zoom, onZoom }: { zoom: number; onZoom: (zoom: number) => void }) {
  const set = (next: number) => onZoom(Math.min(3, Math.max(1, Math.round(next * 100) / 100)))
  return (
    <div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="Afastar"
          disabled={zoom <= 1}
          onClick={() => set(zoom - 0.25)}
          className="grid size-11 shrink-0 touch-manipulation place-items-center rounded-full ring-1 ring-[#111B21]/15 disabled:opacity-35"
        >
          <Minus size={20} />
        </button>
        <input
          type="range"
          aria-label="Zoom"
          min={1}
          max={3}
          step={0.01}
          value={zoom}
          onChange={(event) => set(Number(event.target.value))}
          className="h-11 flex-1 accent-[#25D366]"
        />
        <button
          type="button"
          aria-label="Aproximar"
          disabled={zoom >= 3}
          onClick={() => set(zoom + 0.25)}
          className="grid size-11 shrink-0 touch-manipulation place-items-center rounded-full ring-1 ring-[#111B21]/15 disabled:opacity-35"
        >
          <Plus size={20} />
        </button>
        <span className="w-10 shrink-0 text-right text-sm font-bold tabular-nums">{formatZoom(zoom)}</span>
      </div>
      <p className="mt-2 text-center text-sm text-[#111B21]/65">Arraste para posicionar. Belisca para chegar mais perto.</p>
    </div>
  )
}

export const COVER_ACCEPT = "image/jpeg,image/png,image/webp"

/**
 * Capa: os quadros do trecho (os mesmos da tira, sem decodificar de novo) e arrastar escolhe o momento. A prévia fica
 * parada mostrando o quadro escolhido.
 */
export function CoverPanel({
  frames,
  start,
  end,
  value,
  videoRef,
  error,
  onChange,
  onImage,
}: {
  frames: StripFrame[]
  start: number
  end: number
  value: number
  videoRef: RefObject<HTMLVideoElement | null>
  error: string | null
  onChange: (time: number) => void
  onImage: (file: File) => void
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const seeking = useRef<{ busy: boolean; next: number | null }>({ busy: false, next: null })
  const [dragging, setDragging] = useState(false)
  const inside = frames.filter((frame) => frame.time >= start - 0.3 && frame.time <= end + 0.3)
  const shown = inside.length > 0 ? inside : frames.slice(0, 6)
  const span = Math.max(0.05, end - start)
  const percent = ((clampCover(value, { start, end }) - start) / span) * 100

  function seek(time: number) {
    const video = videoRef.current
    if (!video) return
    const state = seeking.current
    if (state.busy) {
      state.next = time
      return
    }
    state.busy = true
    const done = () => {
      video.removeEventListener("seeked", done)
      state.busy = false
      const next = state.next
      state.next = null
      if (next != null) seek(next)
    }
    video.addEventListener("seeked", done)
    video.currentTime = time
  }

  function pick(clientX: number) {
    const rect = trackRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0) return
    const fraction = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    const time = clampCover(start + fraction * span, { start, end })
    onChange(time)
    seek(time)
  }

  return (
    <div>
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="Quadro da capa"
        aria-valuemin={Math.round(start * 10) / 10}
        aria-valuemax={Math.round(end * 10) / 10}
        aria-valuenow={Math.round(value * 10) / 10}
        aria-valuetext={formatSeconds(value)}
        className="relative h-16 touch-none overflow-hidden rounded-xl bg-[#111B21] outline-none select-none focus-visible:ring-2 focus-visible:ring-[#008069]"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          setDragging(true)
          pick(event.clientX)
        }}
        onPointerMove={(event) => {
          if (dragging) pick(event.clientX)
        }}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        onKeyDown={(event) => {
          const delta = event.key === "ArrowLeft" ? -0.1 : event.key === "ArrowRight" ? 0.1 : 0
          if (!delta) return
          event.preventDefault()
          const time = clampCover(value + delta, { start, end })
          onChange(time)
          seek(time)
        }}
      >
        <div className="flex h-full">
          {shown.map((frame, index) =>
            frame.url ? (
              // Quadros locais do próprio vídeo da pessoa.
              // eslint-disable-next-line @next/next/no-img-element
              <img key={index} src={frame.url} alt="" draggable={false} className="h-full min-w-0 flex-1 object-cover opacity-60" />
            ) : (
              <span key={index} className="h-full min-w-0 flex-1 border-r border-white/5 bg-white/10" />
            ),
          )}
        </div>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-14 -translate-x-1/2 rounded-xl border-[3px] border-[#25D366] bg-white/10"
          style={{ left: `${percent}%` }}
        />
      </div>
      <p className="mt-2 text-sm text-[#111B21]/65">Aparece quando a figurinha não está tocando.</p>
      <input
        ref={inputRef}
        type="file"
        accept={COVER_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ""
          if (file) onImage(file)
        }}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="mt-3 inline-flex h-11 w-full touch-manipulation items-center justify-center gap-2 rounded-full bg-white text-sm font-bold ring-1 ring-[#111B21]/15"
      >
        <Upload size={18} />
        Enviar uma imagem
      </button>
      {error ? (
        <p role="alert" className="mt-2 text-sm font-medium text-[#9B1C1C]">
          {error}
        </p>
      ) : null}
    </div>
  )
}
