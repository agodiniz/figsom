"use client"

import { useEffect, useState } from "react"
import { CookieConsent } from "@/components/consent/cookie-consent"

/**
 * O aviso vem no HTML do servidor: aparece na primeira pintura, em vez de surgir depois da hidratação (era o
 * maior elemento da página e atrasava o LCP). Quem já respondeu não chega a vê-lo: ver lib/early-flags.ts.
 */
export function CookieConsentLoader() {
  const [openSignal, setOpenSignal] = useState(0)

  useEffect(() => {
    const onOpen = () => setOpenSignal((value) => value + 1)
    window.addEventListener("figsom:cookies", onOpen)
    return () => window.removeEventListener("figsom:cookies", onOpen)
  }, [])

  return <CookieConsent openSignal={openSignal} />
}
