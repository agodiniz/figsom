/**
 * Quantas figurinhas este aparelho pediu ao bot hoje (dia de Brasília, o mesmo da cota do bot). Serve para oferecer
 * créditos a quem não tem conta: o site não sabe a cota de um número sem conta, mas sabe que, sem conta, só a
 * primeira do dia é grátis. É uma estimativa (outro celular, pedido direto no bot), então a oferta nunca bloqueia.
 */
const KEY = "figsom-pedidos-bot"
const CHANGE_EVENT = "figsom:pedidos-bot"

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

/** "2026-12-08" no fuso de Brasília. */
export function brazilDay(now = new Date()) {
  return dayFormat.format(now)
}

/** Pedidos de hoje a partir do que foi guardado. Outro dia ou lixo contam 0. */
export function countFor(saved: string | null, today: string) {
  try {
    const parsed = JSON.parse(saved ?? "null") as { day?: unknown; count?: unknown } | null
    if (!parsed || parsed.day !== today || typeof parsed.count !== "number" || !Number.isFinite(parsed.count)) return 0
    return Math.max(0, Math.floor(parsed.count))
  } catch {
    return 0
  }
}

export function requestsToday(now = new Date()) {
  try {
    return countFor(localStorage.getItem(KEY), brazilDay(now))
  } catch {
    return 0
  }
}

/** Chamado quando o link para o bot abre de verdade. */
export function countRequest(now = new Date()) {
  try {
    const day = brazilDay(now)
    localStorage.setItem(KEY, JSON.stringify({ day, count: countFor(localStorage.getItem(KEY), day) + 1 }))
    window.dispatchEvent(new Event(CHANGE_EVENT))
  } catch {
    // Sem armazenamento, a contagem fica em 0 e a oferta só aparece pela cota da conta.
  }
}

export function subscribeRequests(notify: () => void) {
  const onStorage = (event: StorageEvent) => event.key === KEY && notify()
  window.addEventListener(CHANGE_EVENT, notify)
  window.addEventListener("storage", onStorage)
  document.addEventListener("visibilitychange", notify)
  return () => {
    window.removeEventListener(CHANGE_EVENT, notify)
    window.removeEventListener("storage", onStorage)
    document.removeEventListener("visibilitychange", notify)
  }
}
