import { botNumber, normalizeBotNumber } from "@/lib/whatsapp-bot"

const CHECK_EVERY_MS = 60_000
const listeners = new Set<() => void>()
let down = false
/** Número no ar. Começa com o da variável de ambiente e troca para o reserva quando /api/bot manda. */
let number = botNumber()
let last = 0
let timer: ReturnType<typeof setInterval> | undefined

async function check() {
  if (document.visibilityState !== "visible" || Date.now() - last < CHECK_EVERY_MS / 2) return
  last = Date.now()
  try {
    const response = await fetch("/api/bot")
    if (!response.ok) return
    const data = (await response.json()) as { online: boolean | null; number?: string | null }
    // null: o servidor não conseguiu saber. Fica o último estado.
    if (data.online === null) return
    const nextDown = !data.online
    // Fora do ar fica o último número; no ar, vale o que o servidor mandou.
    const nextNumber = data.online ? (normalizeBotNumber(data.number) ?? number) : number
    if (nextDown === down && nextNumber === number) return
    down = nextDown
    number = nextNumber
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

export function currentBotNumber() {
  return number
}

/** "Tentar de novo": confere agora, sem esperar a próxima rodada. */
export function recheckBotStatus() {
  last = 0
  run()
}
