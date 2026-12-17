/**
 * Cadastro pelo WhatsApp em tela cheia (/cadastro/whatsapp e /cadastro/whatsapp/ativar). O pedido em andamento e de
 * onde a pessoa veio ficam no sessionStorage: sobrevivem a ir ao WhatsApp e voltar, a recarregar e ao "Voltar".
 */

export const SIGNUP_PATH = "/cadastro/whatsapp"
export const ACTIVATE_PATH = "/cadastro/whatsapp/ativar"

/** De onde a pessoa veio. O claim (segredo da figurinha publicada sem conta) não vai na URL. */
export type SignupContext = {
  returnTo: string
  stickerId: string | null
  claim: string | null
  place: string
}

export type PendingSignup = {
  phone: string
  code: string
  text: string
  href: string
  expiresAt: number
  /** Quando o WhatsApp foi aberto pela última vez. Null: ainda não abriu (a tela de ativar abre sozinha). */
  openedAt: number | null
}

const CONTEXT_KEY = "figsom:cadastro-whatsapp"
const PENDING_KEY = "figsom:cadastro-whatsapp:pedido"

function read<T>(key: string): T | null {
  try {
    const raw = window.sessionStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) window.sessionStorage.removeItem(key)
    else window.sessionStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Navegação privada sem armazenamento: o fluxo segue na memória da página.
  }
}

export function saveSignupContext(context: SignupContext) {
  write(CONTEXT_KEY, context)
}

export function readSignupContext(): SignupContext | null {
  return read<SignupContext>(CONTEXT_KEY)
}

const listeners = new Set<() => void>()
let cachedRaw: string | null | undefined
let cached: PendingSignup | null = null

export function savePendingSignup(pending: PendingSignup | null) {
  write(PENDING_KEY, pending)
  for (const notify of listeners) notify()
}

/** Para o useSyncExternalStore da tela de ativar. */
export function subscribePendingSignup(notify: () => void) {
  listeners.add(notify)
  return () => {
    listeners.delete(notify)
  }
}

/** O mesmo objeto enquanto o guardado não muda (o useSyncExternalStore compara por referência). */
export function pendingSignupSnapshot(): PendingSignup | null {
  let raw: string | null = null
  try {
    raw = window.sessionStorage.getItem(PENDING_KEY)
  } catch {
    raw = null
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw
    cached = readPendingSignup()
  }
  return cached
}

/** O pedido guardado, se ainda não venceu. */
export function readPendingSignup(): PendingSignup | null {
  const pending = read<PendingSignup>(PENDING_KEY)
  return pending && pending.expiresAt > Date.now() ? pending : null
}

export function clearSignup() {
  write(CONTEXT_KEY, null)
  savePendingSignup(null)
}

/** Endereço da tela do número, com o destino e o lugar (para a medição) na URL. */
export function signupHref({ returnTo, place, phone }: { returnTo: string; place: string; phone?: string }) {
  const params = new URLSearchParams({ volta: returnTo, lugar: place })
  if (phone) params.set("numero", phone)
  return `${SIGNUP_PATH}?${params.toString()}`
}

/** Número do bot e texto, tirados do link wa.me que o servidor devolve. */
function chatParts(href: string) {
  const url = new URL(href)
  return { phone: url.pathname.slice(1), text: url.searchParams.get("text") ?? "" }
}

/** Abre o app do WhatsApp sem sair da página (o wa.me trocaria a página pela do WhatsApp no celular). */
export function appHref(href: string) {
  const { phone, text } = chatParts(href)
  return `whatsapp://send?phone=${phone}&text=${encodeURIComponent(text)}`
}

/** WhatsApp Web, para quem está sem o app. */
export function webHref(href: string) {
  const { phone, text } = chatParts(href)
  return `https://web.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}`
}

/** Celular ou tablet: lá o WhatsApp é app, e o link whatsapp:// abre a conversa direto. */
export function isTouchDevice() {
  return typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches
}
