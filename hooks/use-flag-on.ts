"use client"

import posthog from "posthog-js"
import { useEffect, useState } from "react"
import { whenPosthogReady } from "@/lib/analytics"

/**
 * Chave de desligar no PostHog (feature flag). Ligada por padrão: só desliga quando o PostHog responde que a flag
 * está desligada. Sem PostHog, bloqueado ou com a flag ainda carregando, a função continua ligada.
 */
export function useFlagOn(key: string) {
  const [on, setOn] = useState(true)
  useEffect(() => {
    let stop: (() => void) | undefined
    const cancel = whenPosthogReady(() => {
      stop = posthog.onFeatureFlags(() => {
        setOn(posthog.isFeatureEnabled(key) !== false)
      })
    })
    return () => {
      cancel()
      stop?.()
    }
  }, [key])
  return on
}
