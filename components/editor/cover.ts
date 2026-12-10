"use client"

import { captureThumbnail } from "@/components/editor/source"
import { MAX_PUBLISH_THUMB_BYTES, OUTPUT_SIZE } from "@/lib/constants"
import type { Crop } from "@/lib/crop"

export const COVER_TYPE_MESSAGE = "Usa uma imagem JPG, PNG ou WebP."
const COVER_TYPES = ["image/jpeg", "image/png", "image/webp"]

/** Capa a partir da prévia: para no quadro escolhido e copia o recorte em 512 × 512. */
export async function captureFrameCover(video: HTMLVideoElement, time: number, crop: Crop) {
  video.pause()
  if (Math.abs(video.currentTime - time) > 0.02) {
    await new Promise<void>((resolve) => {
      const done = () => {
        video.removeEventListener("seeked", done)
        resolve()
      }
      video.addEventListener("seeked", done)
      // Alguns navegadores não disparam seeked; o quadro atual serve.
      window.setTimeout(done, 1500)
      video.currentTime = time
    })
  }
  return shrink(await captureThumbnail(video, crop))
}

/** Imagem enviada: recortada no quadrado do meio, 512 × 512, JPEG até 400 kB. */
export async function imageFileCover(file: File) {
  if (!COVER_TYPES.includes(file.type)) throw new Error(COVER_TYPE_MESSAGE)
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error("Não consegui abrir essa imagem. Tenta outra.")
  }
  try {
    const side = Math.min(bitmap.width, bitmap.height)
    const canvas = document.createElement("canvas")
    canvas.width = OUTPUT_SIZE
    canvas.height = OUTPUT_SIZE
    const context = canvas.getContext("2d", { alpha: false })
    if (!context) throw new Error("canvas")
    context.fillStyle = "#ffffff"
    context.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE)
    context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE)
    return await encode(canvas)
  } finally {
    bitmap.close()
  }
}

async function shrink(blob: Blob) {
  if (blob.size <= MAX_PUBLISH_THUMB_BYTES) return blob
  const bitmap = await createImageBitmap(blob)
  const canvas = document.createElement("canvas")
  canvas.width = OUTPUT_SIZE
  canvas.height = OUTPUT_SIZE
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE)
  bitmap.close()
  return encode(canvas)
}

async function encode(canvas: HTMLCanvasElement) {
  for (const quality of [0.82, 0.7, 0.55, 0.4]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality))
    if (blob && blob.size <= MAX_PUBLISH_THUMB_BYTES) return blob
  }
  throw new Error("A capa ficou pesada demais. Tenta outra imagem.")
}
