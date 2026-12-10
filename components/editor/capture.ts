"use client"

import type { Crop } from "@/lib/crop"

const graphs = new WeakMap<
  HTMLVideoElement,
  { context: AudioContext; source: MediaElementAudioSourceNode }
>()

export function canCapturePreview() {
  return (
    typeof HTMLCanvasElement !== "undefined" &&
    "captureStream" in HTMLCanvasElement.prototype &&
    typeof MediaRecorder !== "undefined"
  )
}

export async function captureTrim(options: {
  video: HTMLVideoElement
  crop: Crop
  start: number
  /** Trecho do original, em segundos; a gravação dura duration / speed. */
  duration: number
  speed?: number
  onProgress?: (value: number) => void
}) {
  const speed = options.speed ?? 1
  if (!canCapturePreview()) {
    throw new Error("Este navegador não grava a prévia.")
  }
  const canvas = document.createElement("canvas")
  canvas.width = 512
  canvas.height = 512
  const context = canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("Não consegui preparar a tela de gravação.")

  const canvasStream = canvas.captureStream(24)
  const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()]
  const audio = audioTracksFor(options.video)
  if (audio) tracks.push(...audio)

  const mimeType = pickRecorderMime()
  const recorder = new MediaRecorder(new MediaStream(tracks), {
    ...(mimeType ? { mimeType } : {}),
    videoBitsPerSecond: 900_000,
    audioBitsPerSecond: 96_000,
  })
  const chunks: Blob[] = []
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data)
  }
  const stopped = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve()
    recorder.onerror = () => reject(new Error("A gravação da prévia parou."))
  })

  options.video.pause()
  await waitUntil(options.video, options.start)
  // A prévia grava em tempo real: tocando acelerado, o arquivo já sai acelerado, com o tom preservado.
  options.video.playbackRate = speed
  options.video.preservesPitch = true
  await options.video.play()
  recorder.start(200)

  const end = options.start + options.duration
  const started = performance.now()
  await new Promise<void>((resolve) => {
    const draw = () => {
      context.drawImage(
        options.video,
        options.crop.x,
        options.crop.y,
        options.crop.size,
        options.crop.size,
        0,
        0,
        512,
        512,
      )
      const progress = (options.video.currentTime - options.start) / options.duration
      options.onProgress?.(Math.max(0, Math.min(1, progress)))
      const stalled = performance.now() - started > (options.duration / speed + 3) * 1000
      if (options.video.currentTime >= end - 0.05 || options.video.ended || stalled) {
        resolve()
        return
      }
      requestAnimationFrame(draw)
    }
    requestAnimationFrame(draw)
  })

  options.video.pause()
  if (recorder.state !== "inactive") recorder.stop()
  await stopped
  for (const track of tracks) track.stop()

  const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || "video/webm" })
  if (blob.size < 800) throw new Error("A gravação saiu vazia.")
  return blob
}

function audioTracksFor(video: HTMLVideoElement) {
  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtor) return null
    let graph = graphs.get(video)
    if (!graph) {
      const context = new AudioCtor()
      const source = context.createMediaElementSource(video)
      source.connect(context.destination)
      graph = { context, source }
      graphs.set(video, graph)
    }
    if (graph.context.state === "suspended") void graph.context.resume()
    const destination = graph.context.createMediaStreamDestination()
    graph.source.connect(destination)
    return destination.stream.getAudioTracks()
  } catch (error) {
    console.error("audio capture failed", error)
    return null
  }
}

function pickRecorderMime() {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return ""
  }
  const types = [
    "video/mp4",
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9,opus",
    "video/webm",
  ]
  return types.find((type) => MediaRecorder.isTypeSupported(type)) ?? ""
}

function waitUntil(video: HTMLVideoElement, time: number) {
  return new Promise<void>((resolve) => {
    let settled = false
    const done = () => {
      if (settled) return
      settled = true
      video.removeEventListener("seeked", done)
      window.clearTimeout(timer)
      resolve()
    }
    const timer = window.setTimeout(done, 2000)
    video.addEventListener("seeked", done)
    if (Math.abs(video.currentTime - time) < 0.05 && !video.seeking) {
      done()
      return
    }
    video.currentTime = time
  })
}
