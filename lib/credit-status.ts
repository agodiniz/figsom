export type Recharge = { packageId: string }
/** Grátis de hoje, como GET /api/creditos devolve. `unlock`: quantas por dia confirmar o WhatsApp libera. */
export type FreeStatus = { left: number; perDay: number; verified: boolean; unlock: number }
export type CreditStatus = { userId: string; balance: number; recharge: Recharge | null; free?: FreeStatus | null }

const CHANGE_EVENT = "figsom:credit-status"
let current: CreditStatus | null = null

/** O selo do topo lê o saldo; o aviso de saldo baixo e a cota do editor usam a mesma leitura. */
export function setCreditStatus(status: CreditStatus) {
  current = status
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

export function readCreditStatus() {
  return current
}

export function subscribeCreditStatus(notify: () => void) {
  window.addEventListener(CHANGE_EVENT, notify)
  return () => window.removeEventListener(CHANGE_EVENT, notify)
}
