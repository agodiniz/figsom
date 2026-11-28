import {
  DURATION_TOLERANCE_SECONDS,
  MAX_DURATION_SECONDS,
  MAX_PUBLISH_THUMB_BYTES,
  MAX_PUBLISH_VIDEO_BYTES,
  MIN_DURATION_SECONDS,
} from "@/lib/constants"
import { WHATSAPP_STICKER_SECONDS } from "@/lib/sticker-versions"
import { isSquareOutput } from "@/lib/crop"
import { isJpeg, isMp4, readMp4Info } from "@/lib/mp4"

export type StickerValidation =
  | { ok: true; duration: number }
  | { ok: false; error: string }

export function validateSticker(
  video: Uint8Array,
  thumbnail: Uint8Array,
  options?: { maxDuration?: number },
): StickerValidation {
  const maxDuration = options?.maxDuration ?? MAX_DURATION_SECONDS
  if (video.byteLength === 0 || video.byteLength > MAX_PUBLISH_VIDEO_BYTES) {
    return {
      ok: false,
      error: "A figurinha ficou pesada demais. Encurta o trecho e tenta de novo.",
    }
  }
  if (thumbnail.byteLength === 0 || thumbnail.byteLength > MAX_PUBLISH_THUMB_BYTES) {
    return { ok: false, error: "A capa da figurinha está grande demais." }
  }
  if (!isMp4(video)) {
    return { ok: false, error: "A figurinha precisa ser um MP4." }
  }
  if (!isJpeg(thumbnail)) {
    return { ok: false, error: "A capa precisa ser uma imagem JPEG." }
  }

  const info = readMp4Info(video)
  if (info.duration == null || !Number.isFinite(info.duration)) {
    return { ok: false, error: "Não consegui ler a duração desse MP4." }
  }
  if (info.duration < MIN_DURATION_SECONDS) {
    return { ok: false, error: "O trecho ficou curto demais." }
  }
  if (info.duration > maxDuration + DURATION_TOLERANCE_SECONDS) {
    return {
      ok: false,
      error:
        maxDuration <= WHATSAPP_STICKER_SECONDS
          ? "A versão do WhatsApp passa de 5 segundos."
          : "A figurinha passa de 8 segundos.",
    }
  }
  if (info.width != null && info.height != null && !isSquareOutput(info.width, info.height)) {
    return { ok: false, error: "A figurinha precisa ser quadrada, 512 por 512." }
  }

  return { ok: true, duration: Math.round(info.duration * 100) / 100 }
}
