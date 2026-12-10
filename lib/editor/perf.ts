"use client"

import { track } from "@/lib/analytics"

/**
 * Mede se o editor engasga no aparelho da pessoa: quadros longos (Long Animation Frames, ou Long Tasks onde não
 * houver) enquanto ela edita. Sai um evento editor_desempenho por sessão do editor, com memória e núcleos do aparelho,
 * para achar os celulares que travam (como o Redmi Note 12S) sem precisar deles na mão.
 */
export type PerfSession = { stop: (reason: string) => void }

type DeviceNavigator = Navigator & { deviceMemory?: number }

export function startEditorPerf(extra: Record<string, string | number | boolean | null>): PerfSession {
  if (typeof window === "undefined" || typeof PerformanceObserver === "undefined") return { stop: () => undefined }
  const started = performance.now()
  let count = 0
  let blocking = 0
  let worst = 0
  const supported = PerformanceObserver.supportedEntryTypes ?? []
  const type = supported.includes("long-animation-frame") ? "long-animation-frame" : supported.includes("longtask") ? "longtask" : null
  let observer: PerformanceObserver | null = null
  if (type) {
    observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        count += 1
        blocking += Math.max(0, entry.duration - 50)
        worst = Math.max(worst, entry.duration)
      }
    })
    try {
      observer.observe({ type, buffered: false })
    } catch {
      observer = null
    }
  }
  let stopped = false
  return {
    stop(reason) {
      if (stopped) return
      stopped = true
      observer?.disconnect()
      const seconds = (performance.now() - started) / 1000
      if (seconds < 2) return
      const device = navigator as DeviceNavigator
      track("editor_desempenho", {
        ...extra,
        motivo: reason,
        segundos: Math.round(seconds),
        quadros_longos: count,
        quadros_longos_por_minuto: Math.round((count / seconds) * 60),
        bloqueio_ms: Math.round(blocking),
        pior_quadro_ms: Math.round(worst),
        medicao: type ?? "sem_suporte",
        memoria_gb: device.deviceMemory ?? null,
        nucleos: navigator.hardwareConcurrency ?? null,
      })
    },
  }
}

/** Aparelho com folga para carregar o ffmpeg antes da hora (ele pesa ~30 MB). */
export function canWarmFfmpeg() {
  const device = navigator as DeviceNavigator
  return (device.deviceMemory ?? 4) >= 6 && (navigator.hardwareConcurrency ?? 4) >= 6
}
