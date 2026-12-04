/**
 * Figurinhas que a pessoa já viu, para o feed mostrar primeiro as que ela ainda não viu.
 *
 * Fica num cookie com o começo do id (8 caracteres) das últimas SEEN_LIMIT vistas, da mais antiga para a mais
 * recente: cabe em ~1,4 KB e chega ao servidor já na primeira página. Não identifica ninguém; só ordena o feed.
 */
export const SEEN_COOKIE = "figsom_vistas"
export const SEEN_LIMIT = 150
const PREFIX = /^[0-9a-f]{8}$/
const MAX_AGE_SECONDS = 60 * 60 * 24 * 90

/** Lê o valor do cookie. Qualquer coisa fora do formato fica de fora. */
export function parseSeen(value: string | null | undefined): string[] {
  if (!value) return []
  const seen = new Set<string>()
  for (const part of value.split(".")) {
    if (PREFIX.test(part)) seen.add(part)
  }
  return [...seen].slice(-SEEN_LIMIT)
}

export function seenPrefix(id: string) {
  return id.replaceAll("-", "").slice(0, 8).toLowerCase()
}

/** Junta a figurinha ao fim da lista (a vista mais recente) e corta as mais antigas. */
export function addSeen(list: string[], id: string) {
  const prefix = seenPrefix(id)
  if (!PREFIX.test(prefix)) return list
  return [...list.filter((item) => item !== prefix), prefix].slice(-SEEN_LIMIT)
}

function readCookie() {
  const match = document.cookie.match(new RegExp(`(?:^|; )${SEEN_COOKIE}=([^;]*)`))
  return parseSeen(match?.[1])
}

/**
 * No navegador: marca a figurinha como vista. `completed` = assistiu até o fim (só conta para a conta).
 * Com conta (setAccountSync), também guarda em /api/stickers/vistas, em lotes.
 */
export function markSeen(id: string, completed = false) {
  if (typeof document === "undefined") return
  if (accountSync) queueView(id, completed)
  const before = readCookie()
  const after = addSeen(before, id)
  if (after.length === before.length && after.at(-1) === before.at(-1)) return
  const secure = window.location.protocol === "https:" ? "; Secure" : ""
  document.cookie = `${SEEN_COOKIE}=${after.join(".")}; Path=/; Max-Age=${MAX_AGE_SECONDS}; SameSite=Lax${secure}`
}

// Fila das vistas da conta: junta alguns segundos e manda de uma vez; ao sair da página, manda o que sobrou.
const FLUSH_AFTER_MS = 4000
const BATCH = 50
let accountSync = false
let queue = new Map<string, boolean>()
let flushTimer: number | undefined

/** Liga quando há conta entrada (o feed lê a sessão). Sem conta, a fila nem existe. */
export function setAccountSync(on: boolean) {
  accountSync = on
  if (on) window.addEventListener("pagehide", flushViews)
  else {
    window.removeEventListener("pagehide", flushViews)
    queue = new Map()
  }
}

function queueView(id: string, completed: boolean) {
  queue.set(id, completed || (queue.get(id) ?? false))
  if (queue.size >= BATCH) flushViews()
  else if (flushTimer === undefined) flushTimer = window.setTimeout(flushViews, FLUSH_AFTER_MS)
}

export function flushViews() {
  window.clearTimeout(flushTimer)
  flushTimer = undefined
  if (queue.size === 0) return
  const views = [...queue].slice(0, BATCH).map(([id, completed]) => ({ id, completed }))
  for (const view of views) queue.delete(view.id)
  void fetch("/api/stickers/vistas", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ views }),
    keepalive: true,
  }).catch(() => undefined)
  if (queue.size > 0) flushTimer = window.setTimeout(flushViews, FLUSH_AFTER_MS)
}
