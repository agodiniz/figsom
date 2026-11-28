import { OUTPUT_SIZE } from "@/lib/constants"

export type Crop = {
  x: number
  y: number
  size: number
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

export function computeCrop(
  videoWidth: number,
  videoHeight: number,
  zoom: number,
  centerX: number,
  centerY: number,
): Crop {
  const width = Math.max(2, Math.floor(videoWidth))
  const height = Math.max(2, Math.floor(videoHeight))
  const safeZoom = clamp(zoom, 1, 3)
  const maxSide = Math.min(width, height)
  let size = Math.floor(maxSide / safeZoom)
  if (size % 2 === 1) size -= 1
  const maxEven = maxSide - (maxSide % 2)
  size = clamp(size, 2, Math.max(2, maxEven))

  let x = Math.round(centerX - size / 2)
  let y = Math.round(centerY - size / 2)
  if (x % 2 === 1) x -= 1
  if (y % 2 === 1) y -= 1

  x = clamp(x, 0, Math.max(0, width - size))
  y = clamp(y, 0, Math.max(0, height - size))
  if (x % 2 === 1) x = Math.max(0, x - 1)
  if (y % 2 === 1) y = Math.max(0, y - 1)
  if (x + size > width) x = Math.max(0, width - size - ((width - size) % 2))
  if (y + size > height) y = Math.max(0, height - size - ((height - size) % 2))

  return { x, y, size }
}

export function previewPlacement(
  videoWidth: number,
  videoHeight: number,
  crop: Crop,
  container: number,
) {
  const scale = container / Math.max(crop.size, 1)
  return {
    width: videoWidth * scale,
    height: videoHeight * scale,
    left: -crop.x * scale,
    top: -crop.y * scale,
  }
}

export function isSquareOutput(width: number, height: number) {
  return (
    Math.abs(width - OUTPUT_SIZE) <= 16 && Math.abs(height - OUTPUT_SIZE) <= 16
  )
}
