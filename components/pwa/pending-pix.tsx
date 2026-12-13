"use client"

import { usePathname, useRouter } from "next/navigation"
import { useEffect } from "react"
import { toast } from "sonner"
import { notifyCreditsChanged } from "@/components/credits/credit-badge"
import { authClient } from "@/lib/auth-client"
import { clearPendingPix, isPixOver, readPendingPix } from "@/lib/pending-pix"
import { PLAN_NAME, planHref } from "@/lib/plan-options"

const TOAST_ID = "pix-pendente"
const POLL_MS = 15_000

/** Pix que ficou para trás (foi ao banco, o celular fechou o app): confere em qualquer página e leva de volta ao QR. */
export function PendingPixWatcher() {
  const { data } = authClient.useSession()
  const router = useRouter()
  const pathname = usePathname()
  const userId = data?.user.id ?? null

  useEffect(() => {
    // Na compra, a própria janela do Pix confere.
    if (!userId || pathname === "/plano") return
    let stopped = false
    let busy = false
    let shown = false
    async function check() {
      const pix = readPendingPix(userId as string)
      if (!pix || busy || document.visibilityState !== "visible") return
      busy = true
      try {
        const response = await fetch(`/api/plano/pix?pedido=${pix.orderId}`, { cache: "no-store" })
        if (stopped) return
        if (response.status === 404) {
          clearPendingPix(pix.orderId)
          return
        }
        if (!response.ok) return
        const body = (await response.json()) as { order: { status: string } }
        if (stopped) return
        if (body.order.status === "PAID") {
          clearPendingPix(pix.orderId)
          toast.dismiss(TOAST_ID)
          toast.success(`Pagamento confirmado: ${PLAN_NAME} ativo.`)
          notifyCreditsChanged()
          router.refresh()
        } else if (body.order.status !== "PENDING" || isPixOver(pix.expiresAt)) {
          clearPendingPix(pix.orderId)
          toast.dismiss(TOAST_ID)
        } else if (!shown) {
          shown = true
          toast("Seu Pix está esperando o pagamento.", {
            id: TOAST_ID,
            duration: Infinity,
            closeButton: true,
            action: { label: "Ver QR Code", onClick: () => router.push(planHref("perfil")) },
          })
        }
      } catch {
        // Sem rede: confere na próxima volta.
      } finally {
        busy = false
      }
    }
    const run = () => void check()
    run()
    const timer = window.setInterval(run, POLL_MS)
    document.addEventListener("visibilitychange", run)
    return () => {
      stopped = true
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", run)
      toast.dismiss(TOAST_ID)
    }
  }, [userId, pathname, router])

  return null
}
