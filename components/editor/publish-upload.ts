"use client"

import { captureThumbnail } from "@/components/editor/source"

/** Sem resposta nesse tempo, a publicação vira erro com "Tentar de novo" em vez de girar para sempre. */
const UPLOAD_TIMEOUT_MS = 120_000
const THUMB_TIMEOUT_MS = 10_000

/** fetch não informa o andamento do envio; o XHR sim. */
type UploadData = { error?: string; id?: string; claim?: string; title?: string; thumbnailUrl?: string; videoUrl?: string }

export function uploadWithProgress(
  url: string,
  body: FormData,
  onProgress: (fraction: number) => void,
): Promise<{ ok: boolean; status: number; data: UploadData }> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open("POST", url)
    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress(Math.min(1, event.loaded / event.total))
    }
    request.upload.onload = () => onProgress(1)
    request.onload = () => {
      let data: UploadData = {}
      try {
        data = JSON.parse(request.responseText) as typeof data
      } catch {
        // Resposta sem JSON: fica o texto padrão de erro.
      }
      resolve({ ok: request.status >= 200 && request.status < 300, status: request.status, data })
    }
    request.onerror = () => reject(new Error("network"))
    request.ontimeout = () => reject(new Error("timeout"))
    request.timeout = UPLOAD_TIMEOUT_MS
    request.send(body)
  })
}

/**
 * Capa da figurinha a partir do MP4 exportado. O Safari do iPhone às vezes não carrega um vídeo fora da
 * tela até alguém dar play, então damos um play mudo e desistimos depois de THUMB_TIMEOUT_MS.
 */
export async function thumbnailFromBlob(blob: Blob) {
  const url = URL.createObjectURL(blob)
  const video = document.createElement("video")
  video.muted = true
  video.defaultMuted = true
  video.playsInline = true
  video.setAttribute("playsinline", "")
  video.setAttribute("muted", "")
  video.preload = "auto"
  video.style.cssText = "position:fixed;width:8px;height:8px;left:0;top:0;opacity:0;pointer-events:none"
  document.body.appendChild(video)
  video.src = url
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("thumb timeout")), THUMB_TIMEOUT_MS)
  })
  try {
    return await Promise.race([timeout, grabFrame(video)])
  } finally {
    clearTimeout(timer)
    video.pause()
    video.remove()
    URL.revokeObjectURL(url)
  }
}

async function grabFrame(video: HTMLVideoElement) {
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve()
      video.onerror = () => reject(new Error("thumb"))
      video.load()
      void video.play().then(
        () => video.pause(),
        () => undefined,
      )
    })
  }
  video.pause()
  const target = Math.min(0.15, (video.duration || 0.2) / 2)
  if (Math.abs(video.currentTime - target) > 0.01) {
    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve()
      // Alguns navegadores não disparam seeked; o quadro atual serve de capa.
      setTimeout(resolve, 1500)
      video.currentTime = target
    })
  }
  return captureThumbnail(video, { x: 0, y: 0, size: Math.min(video.videoWidth, video.videoHeight) || 512 })
}
