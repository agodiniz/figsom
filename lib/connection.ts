/** O navegador só sabe se há Wi-Fi ou sinal. O service worker avisa quando a rede existe mas não responde. */
export const NO_NETWORK = "sem-rede"
const PROBE_MS = 8000

let unreachable = false
let timer: ReturnType<typeof setInterval> | undefined
const listeners = new Set<() => void>()

function set(value: boolean) {
  if (unreachable === value) return
  unreachable = value
  clearInterval(timer)
  if (value) timer = setInterval(() => void probe(), PROBE_MS)
  for (const notify of listeners) notify()
}

async function probe() {
  if (!navigator.onLine) return
  try {
    await fetch("/api/versao", { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(6000) })
    set(false)
  } catch {
    // Continua sem rede.
  }
}

function onMessage(event: MessageEvent) {
  if (event.data?.type !== NO_NETWORK || unreachable) return
  // Confere antes de avisar: pode ter sido só um pedido que caiu.
  fetch("/api/versao", { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(6000) }).catch(() => set(true))
}

function onChange() {
  if (navigator.onLine) void probe()
  for (const notify of listeners) notify()
}

export function subscribeConnection(notify: () => void) {
  if (listeners.size === 0) {
    window.addEventListener("online", onChange)
    window.addEventListener("offline", onChange)
    navigator.serviceWorker?.addEventListener("message", onMessage)
  }
  listeners.add(notify)
  return () => {
    listeners.delete(notify)
    if (listeners.size > 0) return
    window.removeEventListener("online", onChange)
    window.removeEventListener("offline", onChange)
    navigator.serviceWorker?.removeEventListener("message", onMessage)
  }
}

export function isOnline() {
  return navigator.onLine && !unreachable
}
