"use client"

import posthog from "posthog-js"
import { useEffect, useRef } from "react"
import { authClient } from "@/lib/auth-client"
import { MP4_SEAL } from "@/lib/mp4-seal"

/**
 * Liga os eventos do navegador à conta: o servidor e o bot mandam os deles com o id da conta, então o funil
 * (cadastro → WhatsApp confirmado → Pix pago) fica numa pessoa só. Ao sair da conta, volta a ser anônimo.
 *
 * Todo evento do navegador leva a configuração dos testes do item 7: `cota_base` (FREE_PER_DAY, que só o servidor
 * conhece) e `mp4_com_selo` (a chave de lib/mp4-seal.ts). Assim dá para comparar os períodos antes e depois.
 */
export function AnalyticsIdentify({ freePerDay }: { freePerDay: number }) {
  const { data: session } = authClient.useSession()
  const userId = session?.user.id ?? null
  const last = useRef<string | null>(null)

  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_POSTHOG_KEY) return
    try {
      if (userId && userId !== last.current) posthog.identify(userId)
      else if (!userId && last.current) posthog.reset()
      // Depois do reset, que apaga as propriedades fixas.
      posthog.register({ cota_base: freePerDay, mp4_com_selo: MP4_SEAL })
    } catch {
      // Analytics nunca pode quebrar o site.
    }
    last.current = userId
  }, [freePerDay, userId])

  return null
}
