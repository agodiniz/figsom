/** Pix à espera de pagamento, guardado no aparelho para reabrir depois de ir ao banco. */
export type PendingPix = {
  userId: string
  orderId: string
  packageId: string
  credits: number
  brCode: string
  qrCode: string
  expiresAt: string
}

const KEY = "figsom-pix"
const RECHARGE_KEY = "figsom-recarga"
/** Quem paga no último minuto ainda é conferido antes de o Pix sumir da tela. */
export const PIX_GRACE_MS = 2 * 60 * 1000

export function isPixOver(expiresAt: string, now = Date.now()) {
  const limit = Date.parse(expiresAt)
  return Number.isNaN(limit) || now > limit + PIX_GRACE_MS
}

export function readPendingPix(userId: string): PendingPix | null {
  try {
    const pix = JSON.parse(localStorage.getItem(KEY) ?? "null") as PendingPix | null
    return pix?.userId === userId && pix.orderId && pix.brCode ? pix : null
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

/** O toque em "Recarregar" leva à compra já com o Pix do pacote. Lido uma vez só, para recarregar a página não gerar outro. */
export function requestRecharge(packageId: string) {
  try {
    sessionStorage.setItem(RECHARGE_KEY, packageId)
  } catch {
    // Sem armazenamento, abre a compra sem pacote escolhido.
  }
}

export function takeRecharge() {
  try {
    const packageId = sessionStorage.getItem(RECHARGE_KEY)
    sessionStorage.removeItem(RECHARGE_KEY)
    return packageId
  } catch {
    return null
  }
}
