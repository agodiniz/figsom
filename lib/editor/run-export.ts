"use client"

import { canCapturePreview, captureTrim } from "@/components/editor/capture"
import { MAX_PUBLISH_VIDEO_BYTES } from "@/lib/constants"
import type { Crop } from "@/lib/crop"
import { canUseWebCodecs, exportWithWebCodecs } from "@/lib/editor/webcodecs-export"
import { isIOSDevice, planForFile } from "@/lib/export-plan"
import { clipEncoded, exportSourceFile, loadFfmpeg, sealEncoded, transcodeToWhatsApp } from "@/lib/export-sticker"
import { MP4_SEAL } from "@/lib/mp4-seal"
import { readMp4Info } from "@/lib/mp4"
import { UNREADABLE_FILE_MESSAGE } from "@/lib/source-file"
import { needsSeparateWhatsappFile, WHATSAPP_CLIP_SECONDS } from "@/lib/sticker-versions"

export type ExportRoute = "webcodecs" | "capture" | "ffmpeg"

/** Onde a exportação estava, para saber qual passo quebrou (exportar_falhou). */
export type ExportStage = "ler_arquivo" | "gravar_previa" | "converter_gravacao" | "carregar_ffmpeg" | "converter_arquivo" | "finalizar"

export type ExportResult = {
  full: Blob
  /** Arquivo do WhatsApp (até 4,9 s); null quando não deu para cortar ou passou do limite. */
  whatsapp: Blob | null
  sealed: Blob | null
  route: ExportRoute
  /** Duração da figurinha em segundos. */
  seconds: number
}

/**
 * Gera a figurinha a partir do trecho escolhido. Ordem: codificador do aparelho (WebCodecs, quando ligado e na 1x),
 * gravação da prévia (iPhone, HEVC e vídeos grandes) e ffmpeg.wasm.
 */
export async function runExport(options: {
  file: File
  width: number
  height: number
  video: HTMLVideoElement | null
  crop: Crop
  start: number
  /** Trecho do original, em segundos. */
  duration: number
  speed: number
  onStatus: (status: string) => void
  onProgress: (progress: number) => void
  onStage: (stage: ExportStage) => void
  /** Avisa enquanto a prévia está sendo gravada: o laço da prévia não pode pular para o início. */
  onCapturing: (capturing: boolean) => void
  /** Solta o vídeo da prévia antes da conversão, para o aparelho ter memória. Devolve como recolocar. */
  parkVideo: () => { restore(): void }
}): Promise<ExportResult> {
  const { file, video, crop, start, duration, speed, onStatus, onProgress } = options
  const finalSeconds = duration / speed
  let route: ExportRoute = "ffmpeg"
  let full: Blob | null = null

  /** Converte o arquivo original com o ffmpeg, separando a falha de carregar da falha de converter. */
  async function convertFile() {
    options.onStage("carregar_ffmpeg")
    await loadFfmpeg()
    options.onStage("converter_arquivo")
    return exportSourceFile(file, start, duration, crop, speed)
  }

  if (speed === 1 && (await canUseWebCodecs())) {
    onStatus("Exportando no seu celular…")
    full = await exportWithWebCodecs({ file, start, seconds: duration, crop, onProgress: (value) => onProgress(value * 0.9) })
    if (full) route = "webcodecs"
  }

  if (!full) {
    options.onStage("ler_arquivo")
    const plan = await planForFile(file, { ios: isIOSDevice(), width: options.width, height: options.height })
    if (plan.route === "capture" && video && canCapturePreview()) {
      route = "capture"
      onStatus("Gravando a figurinha. Deixa a tela ligada por uns segundos.")
      options.onCapturing(true)
      try {
        options.onStage("gravar_previa")
        const recorded = await captureTrim({ video, crop, start, duration, speed, onProgress })
        options.onCapturing(false)
        onStatus("Convertendo para o formato do WhatsApp…")
        onProgress(0.2)
        const parked = options.parkVideo()
        options.onStage("converter_gravacao")
        try {
          const extension = recorded.type.includes("mp4") ? "mp4" : "webm"
          full = await transcodeToWhatsApp(recorded, `gravacao.${extension}`, undefined, finalSeconds)
        } catch (transcodeError) {
          parked.restore()
          throw transcodeError
        }
        parked.restore()
      } catch (captureError) {
        options.onCapturing(false)
        console.error(captureError)
        route = "ffmpeg"
        onStatus("A gravação da prévia falhou. Tentando converter o arquivo…")
        try {
          full = await convertFile()
        } catch (fileError) {
          // Sem ler o arquivo, o ffmpeg não tinha chance: o que importa é por que a gravação falhou.
          if (!plan.unreadable) throw fileError
          throw new Error(UNREADABLE_FILE_MESSAGE, { cause: plan.unreadable })
        }
      }
    } else if (plan.unreadable) {
      throw new Error(UNREADABLE_FILE_MESSAGE, { cause: plan.unreadable })
    } else {
      onStatus("Exportando no seu celular…")
      full = await convertFile()
    }
  }
  options.onStage("finalizar")

  let whatsapp: Blob | null = full
  // Decide pela duração de verdade do arquivo, não só pelo trecho: se saiu mais longo (gravação que atrasou), o
  // servidor recusaria a versão do WhatsApp.
  const realSeconds = readMp4Info(new Uint8Array(await full.arrayBuffer())).duration ?? finalSeconds
  if (needsSeparateWhatsappFile(Math.max(finalSeconds, realSeconds))) {
    onStatus("Cortando os primeiros 5 segundos para o WhatsApp…")
    onProgress(0.92)
    whatsapp = null
    if (route === "webcodecs") {
      whatsapp = await exportWithWebCodecs({ file, start, seconds: WHATSAPP_CLIP_SECONDS, crop })
    }
    if (!whatsapp) {
      try {
        whatsapp = await clipEncoded(full, WHATSAPP_CLIP_SECONDS)
      } catch (clipError) {
        console.error(clipError)
        whatsapp = null
      }
    }
  }
  if (whatsapp && whatsapp.size > MAX_PUBLISH_VIDEO_BYTES) whatsapp = null

  let sealed: Blob | null = null
  if (MP4_SEAL && whatsapp) {
    onStatus("Preparando a versão com marca d'água…")
    onProgress(0.96)
    try {
      sealed = await sealEncoded(whatsapp)
    } catch (sealError) {
      // Sem a cópia com selo, a figurinha sai só com o arquivo limpo.
      console.error(sealError)
    }
    if (sealed && sealed.size > MAX_PUBLISH_VIDEO_BYTES) sealed = null
  }
  return { full, whatsapp, sealed, route, seconds: finalSeconds }
}
