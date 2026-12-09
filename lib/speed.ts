import { WHATSAPP_CLIP_SECONDS } from "./sticker-versions"

/** Velocidades que o editor oferece. 1 é o vídeo original. */
export const SPEEDS = [1, 1.25, 1.5, 2, 3] as const
export type Speed = (typeof SPEEDS)[number]

/**
 * Quanto do vídeo original cabe numa figurinha de até 5s (o limite do WhatsApp) nessa velocidade:
 * a 2x dá para escolher 9,8s do original, que viram 4,9s.
 */
export function maxSelectionSeconds(speed: number, videoDuration: number) {
  return Math.min(videoDuration, WHATSAPP_CLIP_SECONDS * speed)
}

/** Duração da figurinha pronta: o trecho escolhido dividido pela velocidade. */
export function outputSeconds(selectionSeconds: number, speed: number) {
  return selectionSeconds / speed
}

export function formatSpeed(speed: number) {
  return `${String(speed).replace(".", ",")}x`
}

/**
 * Filtro de áudio do ffmpeg para acelerar sem mudar o tom. Cada atempo vai só até 2x nas versões
 * antigas do ffmpeg, então velocidades maiores viram uma corrente (3x = 2x · 1,5x).
 */
export function atempoChain(speed: number) {
  const parts: string[] = []
  let rest = speed
  while (rest > 2 + 1e-9) {
    parts.push("atempo=2")
    rest /= 2
  }
  parts.push(`atempo=${Number(rest.toFixed(4))}`)
  return parts.join(",")
}
