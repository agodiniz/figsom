"use client"

import { useEffect } from "react"
import { authClient } from "@/lib/auth-client"
import { BUILD_ID } from "@/lib/changelog"
import { isInstalled } from "@/lib/install"

/** Registra o service worker e pede para ele guardar o que falta para abrir sem internet. */
export function ServiceWorker() {
  const { data, isPending } = authClient.useSession()
  const signedIn = Boolean(data)
  // Mesmo se a sessão não respondeu, guarda as páginas públicas.
  const ready = !isPending

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {})
  }, [])

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !ready || !("serviceWorker" in navigator)) return
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    if (saveData) return
    let stopped = false
    async function keep() {
      if (document.visibilityState !== "visible" || !navigator.onLine) return
      const full = isInstalled()
      const registration = await navigator.serviceWorker.ready
      // Partes do editor que só carregam ao exportar.
      await Promise.all([import("@/lib/export-sticker"), import("@ffmpeg/ffmpeg"), import("@ffmpeg/util")])
      if (stopped) return
      if (full) void navigator.storage?.persist?.().catch(() => false)
      const resources = performance
        .getEntriesByType("resource")
        .map((entry) => new URL(entry.name))
        .filter((url) => url.origin === location.origin && url.pathname.startsWith("/_next/static/"))
        .map((url) => url.pathname + url.search)
      registration.active?.postMessage({ type: "guardar", build: BUILD_ID, signedIn, full, resources })
    }
    const run = () => void keep().catch(() => undefined)
    // Depois que a página assentou, para não disputar rede com ela.
    const timer = window.setTimeout(run, 4000)
    const retry = window.setInterval(run, 5 * 60 * 1000)
    document.addEventListener("visibilitychange", run)
    window.addEventListener("online", run)
    return () => {
      stopped = true
      window.clearTimeout(timer)
      window.clearInterval(retry)
      document.removeEventListener("visibilitychange", run)
      window.removeEventListener("online", run)
    }
  }, [ready, signedIn])

  return null
}
