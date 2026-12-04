"use client"

import posthog from "posthog-js"
import { useEffect, useRef } from "react"
import { authClient } from "@/lib/auth-client"

/**
 * Liga os eventos do navegador à conta: o servidor e o bot mandam os deles com o id da conta, então o funil
 * (cadastro → WhatsApp confirmado → Pix pago) fica numa pessoa só. Ao sair da conta, volta a ser anônimo.
 */
export function AnalyticsIdentify() {
  const { data: session } = authClient.useSession()
  const userId = session?.user.id ?? null
  const last = useRef<string | null>(null)

  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_POSTHOG_KEY) return
    try {
      if (userId && userId !== last.current) posthog.identify(userId)
      else if (!userId && last.current) posthog.reset()
    } catch {
      // Analytics nunca pode quebrar o site.
    }
    last.current = userId
  }, [userId])

  return null
}
