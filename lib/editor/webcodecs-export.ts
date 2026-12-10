"use client"

import type { Crop } from "@/lib/crop"
import { OUTPUT_SIZE } from "@/lib/constants"

/**
 * Exportação pelo codificador do próprio aparelho (WebCodecs), sem o ffmpeg.wasm. No Android intermediário ela leva
 * poucos segundos, contra dezenas no ffmpeg de uma thread só. Só serve para a velocidade 1x (acelerar o som sem mudar
 * o tom fica com o ffmpeg) e só liga com NEXT_PUBLIC_EDITOR_WEBCODECS=1, até ser conferida no WhatsApp em aparelhos
 * de verdade. Qualquer falha devolve null e o editor segue pelo ffmpeg.
 */
export function webCodecsEnabled() {
  return process.env.NEXT_PUBLIC_EDITOR_WEBCODECS === "1"
}

/** H.264 baseline 3.1 e AAC, o mesmo perfil de lib/whatsapp-encode.ts. */
const VIDEO_CODEC_STRING = "avc1.42E01F"

export async function canUseWebCodecs() {
  if (!webCodecsEnabled()) return false
  if (typeof VideoEncoder === "undefined" || typeof AudioEncoder === "undefined") return false
  try {
    const video = await VideoEncoder.isConfigSupported({
      codec: VIDEO_CODEC_STRING,
      width: OUTPUT_SIZE,
      height: OUTPUT_SIZE,
      bitrate: 700_000,
    })
    const audio = await AudioEncoder.isConfigSupported({
      codec: "mp4a.40.2",
      sampleRate: 44_100,
      numberOfChannels: 2,
      bitrate: 96_000,
    })
    return Boolean(video.supported && audio.supported)
  } catch {
    return false
  }
}

/** Corta [start, start + seconds] do original, recorta e reduz para 512 × 512. */
export async function exportWithWebCodecs(options: {
  file: File
  start: number
  seconds: number
  crop: Crop
  onProgress?: (value: number) => void
}): Promise<Blob | null> {
  try {
    const mb = await import("mediabunny")
    const input = new mb.Input({ source: new mb.BlobSource(options.file), formats: mb.ALL_FORMATS })
    const target = new mb.BufferTarget()
    const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target })
    const conversion = await mb.Conversion.init({
      input,
      output,
      tracks: "primary",
      trim: { start: options.start, end: options.start + options.seconds },
      video: {
        crop: { left: options.crop.x, top: options.crop.y, width: options.crop.size, height: options.crop.size },
        width: OUTPUT_SIZE,
        height: OUTPUT_SIZE,
        fit: "fill",
        frameRate: 30,
        codec: "avc",
        bitrate: 700_000,
        keyFrameInterval: 2,
        forceTranscode: true,
        allowTransformationMetadata: false,
      },
      audio: { codec: "aac", bitrate: 96_000, numberOfChannels: 2, sampleRate: 44_100, forceTranscode: true },
    })
    // Sem som ou sem vídeo, o ffmpeg resolve (ele põe um áudio mudo, que o WhatsApp exige).
    if (!conversion.isValid) return null
    if (!conversion.utilizedTracks.some((track) => track.isAudioTrack())) return null
    if (!conversion.utilizedTracks.some((track) => track.isVideoTrack())) return null
    conversion.onProgress = (progress) => options.onProgress?.(progress)
    await conversion.execute()
    const buffer = target.buffer
    if (!buffer || buffer.byteLength < 32) return null
    return new Blob([buffer], { type: "video/mp4" })
  } catch (error) {
    console.error(error)
    return null
  }
}
