"use client"

import { PROFILE_IMAGES, type ProfileImageKind } from "@/lib/profiles"

/**
 * Recorte da foto e da capa no navegador, no tamanho que o servidor exige (PROFILE_IMAGES): o arquivo que sobe é um
 * JPEG novo, desenhado num canvas. Assim não sobem metadados da foto original (como a localização do EXIF).
 *
 * Tudo em pixels da saída: `scale` multiplica a imagem original e `x`, `y` deslocam o centro dela em relação ao centro
 * do recorte.
 */
export type Crop = { scale: number; x: number; y: number }

export async function loadImage(file: File): Promise<HTMLImageElement> {
  if (!file.type.startsWith("image/")) throw new Error("Escolha uma imagem (JPG, PNG ou WebP).")
  if (file.size > 20_000_000) throw new Error("Essa imagem é grande demais. Escolha uma de até 20 MB.")
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.decoding = "async"
    image.src = url
    await image.decode()
    return image
  } catch {
    URL.revokeObjectURL(url)
    throw new Error("Não consegui abrir essa imagem. Tenta outra.")
  }
}

/** Menor escala em que a imagem cobre o recorte inteiro. */
export function coverScale(kind: ProfileImageKind, image: { naturalWidth: number; naturalHeight: number }) {
  const { width, height } = PROFILE_IMAGES[kind]
  return Math.max(width / image.naturalWidth, height / image.naturalHeight)
}

/** Segura o deslocamento para a imagem nunca deixar buraco no recorte. */
export function clampCrop(kind: ProfileImageKind, image: { naturalWidth: number; naturalHeight: number }, crop: Crop): Crop {
  const { width, height } = PROFILE_IMAGES[kind]
  const scale = Math.max(crop.scale, coverScale(kind, image))
  const maxX = Math.max(0, (image.naturalWidth * scale - width) / 2)
  const maxY = Math.max(0, (image.naturalHeight * scale - height) / 2)
  return { scale, x: Math.min(maxX, Math.max(-maxX, crop.x)), y: Math.min(maxY, Math.max(-maxY, crop.y)) }
}

/** Desenha o recorte e devolve o JPEG, baixando a qualidade até caber no teto do servidor. */
export async function renderCrop(kind: ProfileImageKind, image: HTMLImageElement, crop: Crop): Promise<Blob> {
  const { width, height, maxBytes } = PROFILE_IMAGES[kind]
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d")
  if (!context) throw new Error("Seu navegador não conseguiu preparar a imagem.")
  context.fillStyle = "#ffffff"
  context.fillRect(0, 0, width, height)
  context.imageSmoothingQuality = "high"
  const drawWidth = image.naturalWidth * crop.scale
  const drawHeight = image.naturalHeight * crop.scale
  context.drawImage(image, width / 2 + crop.x - drawWidth / 2, height / 2 + crop.y - drawHeight / 2, drawWidth, drawHeight)
  for (const quality of [0.86, 0.78, 0.7, 0.6, 0.5]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality))
    if (blob && blob.size <= maxBytes) return blob
  }
  throw new Error("A imagem ficou pesada demais. Tenta outra.")
}
