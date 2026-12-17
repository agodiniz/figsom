"use client"

import posthog from "posthog-js"
import { usePathname } from "next/navigation"
import { useEffect, useRef } from "react"
import { MODEL_VERSION, noteAppPath, whenPosthogReady } from "@/lib/analytics"
import { authClient } from "@/lib/auth-client"
import { MP4_SEAL } from "@/lib/mp4-seal"

/**
 * Liga os eventos do navegador à conta: o servidor e o bot mandam os deles com o id da conta, então o funil
 * (cadastro → WhatsApp confirmado → Pix pago) fica numa pessoa só. Ao sair da conta, volta a ser anônimo.
 *
 * Todo evento do navegador leva a configuração dos testes do item 7: `cota_base` (envios por dia com conta, que só o
 * servidor conhece), `cota_sem_conta` e `mp4_com_selo` (a chave de lib/mp4-seal.ts). Assim dá para comparar os períodos antes e depois.
 */
const INTERNAL_KEY = "figsom-interno"

/**
 * Aparelho da equipe: abrir qualquer página com `?interno=1` marca este navegador (e a conta dele) com interno = true,
 * para o filtro de testes do PostHog tirar dos números; `?interno=0` desmarca.
 */
function internalDevice(): boolean {
  try {
    const flag = new URLSearchParams(window.location.search).get("interno")
    if (flag === "1") localStorage.setItem(INTERNAL_KEY, "1")
    if (flag === "0") localStorage.removeItem(INTERNAL_KEY)
    return localStorage.getItem(INTERNAL_KEY) === "1"
  } catch {
    return false
  }
}

/** Propriedades fixas de todo evento do navegador. */
function registerDefaults(freePerDay: number, guestFreePerDay: number, signedIn: boolean) {
  const interno = internalDevice()
  posthog.register({
    cota_base: freePerDay,
    cota_sem_conta: guestFreePerDay,
    mp4_com_selo: MP4_SEAL,
    logado: signedIn,
    modelo_versao: MODEL_VERSION,
    ...(interno ? { interno: true } : {}),
  })
  if (interno) posthog.setPersonProperties({ interno: true })
}

export function AnalyticsIdentify({ freePerDay, guestFreePerDay }: { freePerDay: number; guestFreePerDay: number }) {
  const { data: session, isPending } = authClient.useSession()
  const userId = session?.user.id ?? null
  const last = useRef<string | null>(null)
  const pathname = usePathname()

  // A página anterior, para a origem do feed_aberto (veio da home, de outra página ou de fora).
  useEffect(() => {
    noteAppPath(pathname)
  }, [pathname])

  useEffect(() => {
    // Sessão ainda carregando: não dá para saber se saiu da conta, e um reset aqui apagaria o identify.
    if (isPending && !userId) return
    return whenPosthogReady(() => {
      try {
        if (userId && userId !== last.current) {
          posthog.identify(userId)
          last.current = userId
        } else if (!userId && last.current) {
          posthog.reset()
          last.current = null
        }
        // Depois do reset, que apaga as propriedades fixas. `logado` vai em todo evento (os do feed contam com ela).
        registerDefaults(freePerDay, guestFreePerDay, Boolean(userId))
      } catch {
        // Analytics nunca pode quebrar o site.
      }
    })
  }, [freePerDay, guestFreePerDay, isPending, userId])

  // Trocar o consentimento muda a persistência e pode gerar outro id anônimo. Identifica de novo.
  useEffect(() => {
    if (!userId) return
    const onConsent = () => {
      whenPosthogReady(() => {
        try {
          posthog.identify(userId)
          registerDefaults(freePerDay, guestFreePerDay, true)
          last.current = userId
        } catch {
          // Analytics nunca pode quebrar o site.
        }
      })
    }
    window.addEventListener("figsom:consent", onConsent)
    return () => window.removeEventListener("figsom:consent", onConsent)
  }, [freePerDay, guestFreePerDay, userId])

  return null
}
