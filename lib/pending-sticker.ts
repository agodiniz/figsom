/**
 * Figurinha que esperava créditos: quem foi do editor para a compra sem grátis nem saldo volta dela com o botão
 * "Receber no WhatsApp" pronto, sem refazer o corte. Fica na aba (sessionStorage) e vale 2 horas.
 */
const KEY = "figsom-figurinha-pendente"
const MAX_AGE_MS = 2 * 60 * 60 * 1000
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function savePendingSticker(stickerId: string) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ stickerId, at: Date.now() }))
  } catch {
    // Sem armazenamento, a compra termina sem o atalho de volta.
  }
}

export function readPendingSticker(now = Date.now()): string | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as { stickerId?: unknown; at?: unknown } | null
    if (!saved || typeof saved.stickerId !== "string" || !UUID.test(saved.stickerId)) return null
    if (typeof saved.at !== "number" || now - saved.at > MAX_AGE_MS) return null
    return saved.stickerId
  } catch {
    return null
  }
}

export function clearPendingSticker() {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // Nada guardado.
  }
}
