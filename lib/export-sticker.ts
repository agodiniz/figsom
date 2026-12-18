"use client"

import type { FFmpeg } from "@ffmpeg/ffmpeg"
import type { Crop } from "@/lib/crop"
import { SEAL_IMAGE_PATH } from "@/lib/mp4-seal"
import { atempoChain } from "@/lib/speed"
import { whatsappFilter, whatsappVideoFlags } from "@/lib/whatsapp-encode"

let ffmpegPromise: Promise<FFmpeg> | null = null
let queue: Promise<unknown> = Promise.resolve()

export function loadFfmpeg() {
  if (!ffmpegPromise) {
    ffmpegPromise = loadSingleThread().catch((error: unknown) => {
      ffmpegPromise = null
      throw error
    })
  }
  return ffmpegPromise
}

async function loadSingleThread() {
  const { FFmpeg } = await import("@ffmpeg/ffmpeg")
  const { toBlobURL } = await import("@ffmpeg/util")
  const ffmpeg = new FFmpeg()
  const coreURL = await toBlobURL("/ffmpeg/st/ffmpeg-core.js", "text/javascript")
  const wasmURL = await toBlobURL("/ffmpeg/st/ffmpeg-core.wasm", "application/wasm")
  await ffmpeg.load({
    classWorkerURL: new URL("/ffmpeg/class/worker.js", window.location.origin).href,
    coreURL,
    wasmURL,
  })
  return ffmpeg
}

/**
 * Converte uma gravação para o formato do WhatsApp. `seconds` corta no tamanho do trecho: a gravação da prévia
 * (iPhone) roda em tempo real e pode passar do trecho quando o vídeo demora a começar ou trava no meio.
 */
export async function transcodeToWhatsApp(input: Blob, name: string, crop?: Crop, seconds?: number) {
  return enqueue(() => transcode(input, name, crop, seconds))
}

export async function clipEncoded(blob: Blob, seconds: number) {
  return enqueue(() => transcode(blob, "completo.mp4", undefined, seconds))
}

/**
 * Cópia do MP4 do WhatsApp (já 512×512) com o selo do bot por cima, para quem está sem crédito (lib/mp4-seal.ts).
 */
export async function sealEncoded(blob: Blob) {
  return enqueue(() => seal(blob))
}

/**
 * Corta o trecho [start, start + duration] do original e, com speed acima de 1, acelera vídeo e som:
 * a figurinha sai com duration / speed segundos.
 */
export async function exportSourceFile(file: File, start: number, duration: number, crop: Crop, speed = 1) {
  return enqueue(() => exportMounted(file, start, duration, crop, speed))
}

async function exportMounted(file: File, start: number, duration: number, crop: Crop, speed: number) {
  const filter = speedFilter(whatsappFilter(crop), speed)
  const audio = speed === 1 ? undefined : atempoChain(speed)
  const outputDuration = duration / speed
  const ffmpeg = await loadFfmpeg()
  const { FFFSType } = await import("@ffmpeg/ffmpeg")
  const safe = new File([file], safeName(file), { type: file.type || "video/mp4" })
  let mounted = false
  try {
    try {
      await ffmpeg.createDir("/entrada")
    } catch {
      // The folder stays between exports.
    }
    await ffmpeg.mount(FFFSType.WORKERFS, { files: [safe] }, "/entrada")
    mounted = true
    const input = [
      "-ss",
      start.toFixed(3),
      "-t",
      duration.toFixed(3),
      "-i",
      `/entrada/${safe.name}`,
    ]
    return await encode(ffmpeg, input, outputDuration, filter, audio)
  } catch (error) {
    if (file.size <= 20 * 1024 * 1024) {
      const { fetchFile } = await import("@ffmpeg/util")
      const name = safeName(file)
      await ffmpeg.writeFile(name, await fetchFile(file))
      try {
        const input = ["-ss", start.toFixed(3), "-t", duration.toFixed(3), "-i", name]
        return await encode(ffmpeg, input, outputDuration, filter, audio)
      } finally {
        await remove(ffmpeg, name)
      }
    }
    throw error instanceof Error ? error : new Error(friendly())
  } finally {
    if (mounted) {
      try {
        await ffmpeg.unmount("/entrada")
      } catch {
        // Already unmounted after a failed load.
      }
    }
  }
}

async function transcode(blob: Blob, name: string, crop?: Crop, seconds?: number) {
  const ffmpeg = await loadFfmpeg()
  const bytes = new Uint8Array(await blob.arrayBuffer())
  await ffmpeg.writeFile(name, bytes)
  const input = seconds == null ? ["-i", name] : ["-t", seconds.toFixed(3), "-i", name]
  try {
    return await encode(ffmpeg, input, seconds ?? 8, whatsappFilter(crop))
  } finally {
    await remove(ffmpeg, name)
  }
}

async function seal(blob: Blob) {
  const ffmpeg = await loadFfmpeg()
  const input = "limpa.mp4"
  const image = "selo.png"
  const output = "com-selo.mp4"
  const response = await fetch(SEAL_IMAGE_PATH)
  if (!response.ok) throw new Error("Não consegui carregar a marca d'água.")
  await ffmpeg.writeFile(input, new Uint8Array(await blob.arrayBuffer()))
  await ffmpeg.writeFile(image, new Uint8Array(await response.arrayBuffer()))
  try {
    for (const profile of ["baseline", "main"] as const) {
      await remove(ffmpeg, output)
      const code = await ffmpeg.exec(
        [
          "-i",
          input,
          "-i",
          image,
          "-filter_complex",
          "[0:v][1:v]overlay=0:0:format=auto,format=yuv420p[out]",
          "-map",
          "[out]",
          "-map",
          "0:a:0?",
          ...whatsappVideoFlags(profile),
          output,
        ],
        120_000,
      )
      if (code !== 0) continue
      const data = await ffmpeg.readFile(output)
      if (typeof data === "string") break
      const copy = new Uint8Array(data.byteLength)
      copy.set(data)
      const result = new Blob([copy], { type: "video/mp4" })
      if (result.size > 32) return result
    }
    throw new Error("Não consegui pôr a marca d'água na figurinha.")
  } finally {
    await remove(ffmpeg, input)
    await remove(ffmpeg, image)
    await remove(ffmpeg, output)
  }
}

function speedFilter(filter: string, speed: number) {
  return speed === 1 ? filter : `setpts=PTS/${speed},${filter}`
}

async function encode(ffmpeg: FFmpeg, input: string[], duration: number, filter: string, audioFilter?: string) {
  const output = "figurinha.mp4"
  const af = audioFilter ? ["-af", audioFilter] : []
  const attempts = [
    [...input, "-map", "0:v:0", "-map", "0:a:0?", "-vf", filter, ...af, ...whatsappVideoFlags("baseline"), "-shortest", output],
    [...input, "-map", "0:v:0", "-map", "0:a:0?", "-vf", filter, ...af, ...whatsappVideoFlags("main"), "-shortest", output],
    [
      ...input,
      "-f",
      "lavfi",
      "-t",
      Math.max(duration, 0.4).toFixed(3),
      "-i",
      "anullsrc=channel_layout=stereo:sample_rate=44100",
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-vf",
      filter,
      ...whatsappVideoFlags("baseline"),
      "-shortest",
      output,
    ],
  ]
  const logs: string[] = []
  const onLog = ({ message }: { message: string }) => {
    logs.push(message)
    if (logs.length > 40) logs.shift()
  }
  ffmpeg.on("log", onLog)
  try {
    for (const args of attempts) {
      await remove(ffmpeg, output)
      const code = await ffmpeg.exec(args, 180_000)
      if (code === 0) {
        const data = await ffmpeg.readFile(output)
        if (typeof data === "string") break
        const copy = new Uint8Array(data.byteLength)
        copy.set(data)
        const result = new Blob([copy], { type: "video/mp4" })
        if (result.size > 32) return result
      }
    }
    throw new Error(friendly(logs))
  } finally {
    ffmpeg.off("log", onLog)
    await remove(ffmpeg, output)
  }
}

function safeName(file: File) {
  const fromName = file.name.toLowerCase().match(/\.(mp4|mov|webm)$/)?.[0]
  if (fromName) return `origem${fromName}`
  if (file.type.includes("quicktime")) return "origem.mov"
  if (file.type.includes("webm")) return "origem.webm"
  return "origem.mp4"
}

async function remove(ffmpeg: FFmpeg, path: string) {
  try {
    await ffmpeg.deleteFile(path)
  } catch {
    // Missing files are expected between attempts.
  }
}

function friendly(logs: string[] = []) {
  const text = logs.join("\n").toLowerCase()
  if (text.includes("hevc") || text.includes("hvc1") || text.includes("decoder") || text.includes("invalid data")) {
    return "Não consegui ler esse vídeo. Se ele veio de um iPhone em HEVC, deixa a prévia tocar e tenta exportar de novo."
  }
  return "Não consegui exportar neste aparelho. O Figurinhas com áudio converte o vídeo aqui mesmo; Chrome no Android e Safari atualizado funcionam melhor."
}

function enqueue<T>(task: () => Promise<T>) {
  const run = queue.then(task, task)
  queue = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}
