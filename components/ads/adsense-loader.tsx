"use client"

import { useEffect, useSyncExternalStore } from "react"
import { authClient } from "@/lib/auth-client"
import { readConsent } from "@/lib/consent"
import { readCreditStatus, subscribeCreditStatus } from "@/lib/credit-status"

const SCRIPT_ID = "adsense-script"

/**
 * Carrega o script do AdSense só para quem aceitou os cookies ("Aceitar" cobre medição e anúncios).
 * Sem aceite, nada do Google entra na página: é o que a política de cookies promete.
 * Aceitar depois carrega na hora; recusar depois para de carregar na próxima página (o script já carregado
 * não sai da aba aberta) e apaga os cookies primários do Google, ver writeConsent.
 *
 * Quem tem o Plano Ilimitado não vê anúncio: com conta, o script só entra depois de o plano ser lido
 * (components/credits/credit-badge.tsx).
 */
export function AdsenseLoader({ client }: { client: string }) {
  const { data, isPending } = authClient.useSession()
  const status = useSyncExternalStore(subscribeCreditStatus, readCreditStatus, () => null)
  const userId = data?.user.id ?? null
  const adFree = isPending || (userId !== null && (status?.userId !== userId || status.plan?.active))

  useEffect(() => {
    if (adFree) return
    const load = () => {
      if (readConsent() !== "measurement" || document.getElementById(SCRIPT_ID)) return
      const script = document.createElement("script")
      script.id = SCRIPT_ID
      script.async = true
      script.crossOrigin = "anonymous"
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`
      document.head.appendChild(script)
    }
    load()
    window.addEventListener("figsom:consent", load)
    return () => window.removeEventListener("figsom:consent", load)
  }, [client, adFree])

  return null
}
