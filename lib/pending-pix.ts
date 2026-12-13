/** Pix do plano à espera de pagamento, guardado no aparelho para reabrir depois de ir ao banco. */
import type { PlanOption } from "@/lib/app-config"

export type PendingPix = {
  userId: string
  orderId: string
  option: PlanOption
  brCode: string
  qrCode: string
  expiresAt: string
}

const KEY = "figsom-pix"
/** Quem paga no último minuto ainda é conferido antes de o Pix sumir da tela. */
export const PIX_GRACE_MS = 2 * 60 * 1000

export function isPixOver(expiresAt: string, now = Date.now()) {
  const limit = Date.parse(expiresAt)
  return Number.isNaN(limit) || now > limit + PIX_GRACE_MS
}

export function readPendingPix(userId: string): PendingPix | null {
  try {
    const pix = JSON.parse(localStorage.getItem(KEY) ?? "null") as PendingPix | null
    // Um Pix de créditos guardado por uma versão antiga não tem `option`: não se reabre.
    return pix?.userId === userId && pix.orderId && pix.brCode && pix.option ? pix : null
  } catch {
    return null
  }
}

export function savePendingPix(pix: PendingPix) {
  try {
    localStorage.setItem(KEY, JSON.stringify(pix))
  } catch {
    // Sem armazenamento, o Pix vale enquanto a tela estiver aberta.
  }
}

/** Só apaga o pedido informado: outra aba pode já ter gerado um Pix mais novo. */
export function clearPendingPix(orderId: string) {
  try {
    const pix = JSON.parse(localStorage.getItem(KEY) ?? "null") as PendingPix | null
    if (pix?.orderId === orderId) localStorage.removeItem(KEY)
  } catch {
    // Nada guardado.
  }
}
