"use client"

import { useCallback, useRef, useState, type PointerEvent as ReactPointerEvent } from "react"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Slider } from "@/components/ui/slider"
import { clampCrop, coverScale, renderCrop, type Crop } from "@/lib/profile-image"
import { PROFILE_IMAGES, type ProfileImageKind } from "@/lib/profiles"

/**
 * Ajustar a foto ou a capa antes de salvar, como no X: arrastar para posicionar e o controle para aproximar. A foto
 * aparece num círculo; a capa, na proporção 3:1.
 */
export function ImageCropper({
  kind,
  image,
  onCancel,
  onDone,
}: {
  kind: ProfileImageKind
  image: HTMLImageElement
  onCancel: () => void
  onDone: (blob: Blob) => Promise<void>
}) {
  const { width, height } = PROFILE_IMAGES[kind]
  const base = coverScale(kind, image)
  const [zoom, setZoom] = useState(1)
  const [crop, setCrop] = useState<Crop>({ scale: base, x: 0, y: 0 })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [frameWidth, setFrameWidth] = useState(0)
  const drag = useRef<{ x: number; y: number; crop: Crop } | null>(null)

  // Ref de callback: o diálogo monta o conteúdo depois do primeiro efeito, e um useEffect com useRef via o quadro
  // ainda nulo e nunca media a largura. Aí a imagem ficava com o centro no canto do quadro.
  const frameRef = useCallback((node: HTMLDivElement | null) => {
    if (!node) return
    setFrameWidth(node.getBoundingClientRect().width)
    const observer = new ResizeObserver(([entry]) => setFrameWidth(entry.contentRect.width))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  // Pixels da tela para pixels da saída.
  const ratio = frameWidth > 0 ? frameWidth / width : 1

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, y: event.clientY, crop }
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const start = drag.current
    if (!start) return
    const next = {
      ...start.crop,
      x: start.crop.x + (event.clientX - start.x) / ratio,
      y: start.crop.y + (event.clientY - start.y) / ratio,
    }
    setCrop(clampCrop(kind, image, next))
  }

  function onZoom(value: number) {
    setZoom(value)
    setCrop((current) => clampCrop(kind, image, { ...current, scale: base * value }))
  }

  async function save() {
    setSaving(true)
    setError(null)
    try {
      await onDone(await renderCrop(kind, image, crop))
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Não deu para salvar a imagem.")
      setSaving(false)
    }
  }

  const shownWidth = image.naturalWidth * crop.scale * ratio
  const shownHeight = image.naturalHeight * crop.scale * ratio

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onCancel()}>
      <DialogContent className="gap-4 sm:max-w-lg" showCloseButton={false}>
        <div className="flex items-center justify-between gap-3">
          <button type="button" onClick={onCancel} disabled={saving} className="h-10 rounded-full px-3 text-sm font-semibold hover:bg-[#111B21]/5">
            Cancelar
          </button>
          <DialogTitle className="text-base font-bold">{kind === "avatar" ? "Ajustar foto" : "Ajustar capa"}</DialogTitle>
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            data-testid="crop-apply"
            className="h-10 rounded-full bg-[#111B21] px-4 text-sm font-semibold text-white disabled:opacity-50"
          >
            {saving ? "Salvando…" : "Aplicar"}
          </button>
        </div>
        <DialogDescription className="sr-only">Arraste para posicionar e use o controle para aproximar.</DialogDescription>
        <div
          ref={frameRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          className="relative w-full cursor-grab touch-none overflow-hidden rounded-lg bg-black select-none active:cursor-grabbing"
          style={{ aspectRatio: `${width} / ${height}` }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={image.src}
            alt=""
            draggable={false}
            className="pointer-events-none absolute max-w-none"
            style={{
              width: shownWidth,
              height: shownHeight,
              left: frameWidth / 2 + crop.x * ratio - shownWidth / 2,
              top: (frameWidth * height) / width / 2 + crop.y * ratio - shownHeight / 2,
            }}
          />
          {kind === "avatar" ? (
            <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_rgb(0_0_0/0.55)] ring-2 ring-white/80" />
          ) : (
            <span aria-hidden="true" className="pointer-events-none absolute inset-0 ring-2 ring-white/80 ring-inset" />
          )}
        </div>
        <label className="flex items-center gap-3 text-sm text-[#111B21]/65">
          <span aria-hidden="true">−</span>
          <Slider
            aria-label="Aproximar"
            min={1}
            max={4}
            step={0.01}
            value={[zoom]}
            onValueChange={([value]) => onZoom(value)}
            className="flex-1"
          />
          <span aria-hidden="true">+</span>
        </label>
        {error ? (
          <p role="alert" className="text-sm text-[#B3261E]">
            {error}
          </p>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
