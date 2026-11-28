"use client"

import dynamic from "next/dynamic"
import { useEffect, useState } from "react"

const CookieConsent = dynamic(
  () => import("@/components/consent/cookie-consent").then((mod) => mod.CookieConsent),
  { ssr: false },
)

export function CookieConsentLoader() {
  const [openSignal, setOpenSignal] = useState(0)

  useEffect(() => {
    const onOpen = () => setOpenSignal((value) => value + 1)
    window.addEventListener("figsom:cookies", onOpen)
    return () => window.removeEventListener("figsom:cookies", onOpen)
  }, [])

  return <CookieConsent openSignal={openSignal} />
}
