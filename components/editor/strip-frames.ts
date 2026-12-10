"use client"

import { useEffect, useMemo, useState } from "react"
import { stripFrameTimes } from "@/lib/trim"

export type StripFrame = { time: number; url: string | null }

const TILE = 72

/**
 * Quadros da tira de corte. Para não disputar o decodificador com a prévia, começa só depois que ela já está
 * tocando, lê um quadro por vez nos intervalos livres do navegador e entrega em lotes (poucas renderizações). Cada
 * quadro vira um JPEG pequeno (toBlob, fora da thread principal) e é reaproveitado pela tira e pela capa.
 */
export function useStripFrames(src: string, duration: number, enabled: boolean, ready: boolean) {
  const key = `${src}|${duration}`
  const [loaded, setLoaded] = useState<{ key: string; urls: (string | null)[] }>({ key: "", urls: [] })
  const frames = useMemo<StripFrame[]>(
    () =>
      stripFrameTimes(duration).map((time, index) => ({
        time,
        url: loaded.key === key ? (loaded.urls[index] ?? null) : null,
      })),
    [duration, key, loaded],
  )

  useEffect(() => {
    const times = stripFrameTimes(duration)
    if (!enabled || !ready) return
    let cancelled = false
    const urls: string[] = []
    const video = document.createElement("video")
    video.muted = true
    video.playsInline = true
    video.preload = "auto"
    video.setAttribute("playsinline", "")
    video.style.cssText = "position:fixed;width:2px;height:2px;left:-9999px;top:0;opacity:0;pointer-events:none"
    document.body.appendChild(video)
    const canvas = document.createElement("canvas")
    canvas.width = TILE
    canvas.height = TILE
    const context = canvas.getContext("2d", { alpha: false })

    const run = async () => {
      await new Promise<void>((resolve, reject) => {
        video.onloadeddata = () => resolve()
        video.onerror = () => reject(new Error("frames"))
        video.src = src
      })
      const pending: { index: number; url: string }[] = []
      const flush = () => {
        if (cancelled || pending.length === 0) return
        const batch = pending.splice(0)
        setLoaded((current) => {
          const next = current.key === key ? current.urls.slice() : times.map(() => null)
          for (const { index, url } of batch) next[index] = url
          return { key, urls: next }
        })
      }
      for (let index = 0; index < times.length; index += 1) {
        if (cancelled || !context) return
        await idle()
        await seek(video, times[index])
        if (cancelled) return
        const side = Math.min(video.videoWidth, video.videoHeight)
        if (!side) continue
        context.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, TILE, TILE)
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.7))
        if (!blob || cancelled) continue
        const url = URL.createObjectURL(blob)
        urls.push(url)
        pending.push({ index, url })
        if (pending.length >= 4) flush()
      }
      flush()
    }

    // Um respiro depois que a prévia começa a tocar: o primeiro segundo do editor é dela.
    const timer = window.setTimeout(() => {
      void run().catch(() => undefined).finally(() => {
        video.removeAttribute("src")
        video.load()
        video.remove()
      })
    }, 600)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
      video.removeAttribute("src")
      video.load()
      video.remove()
      for (const url of urls) URL.revokeObjectURL(url)
    }
  }, [duration, enabled, key, ready, src])

  return frames
}

function idle() {
  return new Promise<void>((resolve) => {
    if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(() => resolve(), { timeout: 250 })
    else window.setTimeout(resolve, 16)
  })
}

function seek(video: HTMLVideoElement, time: number) {
  return new Promise<void>((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      video.removeEventListener("seeked", finish)
      resolve()
    }
    video.addEventListener("seeked", finish)
    // Alguns Androids não disparam seeked para o mesmo tempo; não trava a tira por isso.
    window.setTimeout(finish, 1500)
    video.currentTime = Math.max(0, time)
  })
}
