"use client"

import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"

export type UnseenCounts = { notifications: number; shares: number }

/**
 * Quantas notificações e figurinhas recebidas a conta ainda não viu (o número no avatar e no menu). Busca ao abrir,
 * ao trocar de página e ao voltar para o app. Em /notificacoes e /recebidas, a contagem daquela página zera (abrir
 * marca como vistas).
 */
export function useUnseenCounts(enabled: boolean): UnseenCounts {
  const pathname = usePathname()
  const [counts, setCounts] = useState<UnseenCounts>({ notifications: 0, shares: 0 })

  useEffect(() => {
    if (!enabled) return
    let alive = true
    const load = () => {
      if (document.visibilityState !== "visible") return
      void fetch("/api/notificacoes", { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : null))
        .then((data: Partial<UnseenCounts> | null) => {
          if (alive && data && typeof data.notifications === "number" && typeof data.shares === "number") {
            setCounts({ notifications: data.notifications, shares: data.shares })
          }
        })
        .catch(() => undefined)
    }
    load()
    document.addEventListener("visibilitychange", load)
    return () => {
      alive = false
      document.removeEventListener("visibilitychange", load)
    }
  }, [enabled, pathname])

  return {
    notifications: pathname === "/notificacoes" ? 0 : counts.notifications,
    shares: pathname === "/recebidas" ? 0 : counts.shares,
  }
}
