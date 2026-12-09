/**
 * No navegador: conta o que acontece com cada figurinha do feed (apareceu, tocou com som, ouviu até o fim, passou
 * direto) para a nota do algoritmo (lib/ranking.ts). Com ou sem conta, sem identificar ninguém: só o id da figurinha
 * e o tipo. Junta alguns segundos e manda de uma vez em /api/stickers/sinais; ao sair da página, manda o que sobrou.
 * Cada tipo conta uma vez por figurinha nesta sessão do navegador.
 */
import { MAX_SIGNALS, type SignalKind } from "@/lib/feed-ranking"

const FLUSH_AFTER_MS = 5000
const SENT_KEY = "figsom:sinais"
const MAX_SENT = 2000

let queue: { id: string; tipo: SignalKind }[] = []
let timer: number | undefined
let listening = false
const sentInMemory = new Set<string>()

function sentList(): string[] {
  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(SENT_KEY) ?? "[]")
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : []
  } catch {
    return []
  }
}

function remember(key: string) {
  sentInMemory.add(key)
  try {
    const list = sentList()
    list.push(key)
    window.sessionStorage.setItem(SENT_KEY, JSON.stringify(list.slice(-MAX_SENT)))
  } catch {
    // Sem armazenamento: vale a memória da aba.
  }
}

/** Conta um sinal da figurinha (uma vez por tipo nesta sessão do navegador). */
export function recordSignal(id: string, tipo: SignalKind) {
  if (typeof window === "undefined" || !id) return
  const key = `${tipo}:${id}`
  if (sentInMemory.has(key) || sentList().includes(key)) return
  remember(key)
  queue.push({ id, tipo })
  if (!listening) {
    listening = true
    window.addEventListener("pagehide", flushSignals)
  }
  if (queue.length >= MAX_SIGNALS) flushSignals()
  else if (timer === undefined) timer = window.setTimeout(flushSignals, FLUSH_AFTER_MS)
}

export function flushSignals() {
  window.clearTimeout(timer)
  timer = undefined
  if (queue.length === 0) return
  const sinais = queue.slice(0, MAX_SIGNALS)
  queue = queue.slice(MAX_SIGNALS)
  void fetch("/api/stickers/sinais", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sinais }),
    keepalive: true,
  }).catch(() => undefined)
  if (queue.length > 0) timer = window.setTimeout(flushSignals, FLUSH_AFTER_MS)
}
