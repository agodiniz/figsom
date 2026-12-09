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
  try {
    return await decodeUrl(URL.createObjectURL(await normalize(file)))
  } catch {
    throw new Error("Não consegui abrir essa imagem. Tenta outra.")
  }
}

/** Maior lado da cópia que o recorte usa: sobra para a capa (1500 px) e poupa memória no celular. */
export const MAX_SOURCE_SIDE = 2000

/**
 * Foto de celular chega enorme (12 a 48 MP) e girada pelo EXIF. No Safari do iPhone o tamanho que a imagem informa
 * nem sempre bate com o que ela desenha, e o recorte saía deslocado, com uma faixa preta. Aqui a foto é desenhada já
 * de pé e reduzida num canvas; dessa cópia em diante tamanho e desenho sempre batem.
 */
async function normalize(file: File): Promise<Blob> {
  const source = await openSource(file)
  try {
    const fit = Math.min(1, MAX_SOURCE_SIDE / Math.max(source.width, source.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.round(source.width * fit))
    canvas.height = Math.max(1, Math.round(source.height * fit))
    const context = canvas.getContext("2d")
    if (!context) throw new Error("sem canvas")
    context.imageSmoothingQuality = "high"
    context.drawImage(source.drawable, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92))
    if (!blob) throw new Error("sem blob")
    return blob
  } finally {
    source.close()
  }
}

type Source = { drawable: CanvasImageSource; width: number; height: number; close: () => void }

async function openSource(file: File): Promise<Source> {
  if (typeof createImageBitmap === "function") {
    try {
      // O bitmap já vem de pé (imageOrientation "from-image") e com largura e altura de pé.
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
      return { drawable: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() }
    } catch {
      // Navegador antigo: cai no <img>.
    }
  }
  const image = await decodeUrl(URL.createObjectURL(file))
  return {
    drawable: image,
    width: image.naturalWidth,
    height: image.naturalHeight,
    close: () => URL.revokeObjectURL(image.src),
  }
}

async function decodeUrl(url: string): Promise<HTMLImageElement> {
  const image = new Image()
  image.decoding = "async"
  image.src = url
  try {
    await image.decode()
    return image
  } catch (problem) {
    URL.revokeObjectURL(url)
    throw problem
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
