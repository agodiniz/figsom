import { botNumber } from "@/lib/whatsapp-bot"

const CHECK_EVERY_MS = 60_000
const listeners = new Set<() => void>()
let down = false
let last = 0
let timer: ReturnType<typeof setInterval> | undefined

async function check() {
  if (document.visibilityState !== "visible" || Date.now() - last < CHECK_EVERY_MS / 2) return
  last = Date.now()
  try {
    const response = await fetch("/api/bot")
    if (!response.ok) return
    const { online } = (await response.json()) as { online: boolean | null }
    // null: o servidor não conseguiu saber. Fica o último estado.
    if (online === null || down === !online) return
    down = !online
    for (const notify of listeners) notify()
  } catch {
    // Sem rede: fica o último estado.
  }
}

const run = () => void check()

export function subscribeBotStatus(notify: () => void) {
  listeners.add(notify)
  if (listeners.size === 1 && botNumber()) {
    run()
    timer = setInterval(run, CHECK_EVERY_MS)
    document.addEventListener("visibilitychange", run)
  }
  return () => {
    listeners.delete(notify)
    if (listeners.size > 0) return
    clearInterval(timer)
    document.removeEventListener("visibilitychange", run)
  }
}

export function isBotDown() {
  return down
}
