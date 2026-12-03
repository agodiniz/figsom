/**
 * Estado da confirmação do WhatsApp no navegador. O modal da entrada, o bloco da Carteira e dos Créditos, o menu
 * da conta e os avisos perto dos botões do bot leem daqui, então a mensagem pronta é uma só e a confirmação
 * aparece em todos ao mesmo tempo.
 *
 * A mensagem (com o código) é gerada assim que algum deles aparece: o botão já é um link comum para o WhatsApp,
 * sem bloqueio de pop-up. Fica guardada na aba (sessionStorage) para recarregar a página não gastar outra.
 */

export type PhoneConfirmation = {
  /** "CONFIRMAR-XXXXXXXXXX", como vai na mensagem. */
  code: string
  /** A mensagem inteira, para copiar. */
  text: string
  /** wa.me com a mensagem pronta. */
  href: string
  expiresAt: number
  /** Quando a pessoa tocou para abrir o WhatsApp. Daí em diante o site consulta se o bot já confirmou. */
  openedAt: number | null
}

export type PhoneState = {
  userId: string | null
  /** Celular da conta, já formatado: "(11) 91234-5678". */
  phone: string | null
  /** null enquanto não leu do servidor. */
  verified: boolean | null
  confirmation: PhoneConfirmation | null
  preparing: boolean
  error: string | null
  /** A mensagem anterior venceu sem chegar ao bot. */
  expired: boolean
  promptOpen: boolean
}

const CHANGE_EVENT = "figsom:phone"
const CONFIRMED_EVENT = "figsom:phone-confirmed"
const STORAGE_PREFIX = "figsom-whatsapp-mensagem:"
const POLL_MS = 4000
/** Mensagem ainda não usada com menos que isso de validade: gera outra, para não vencer no meio do caminho. */
const MIN_LEFT_MS = 5 * 60_000
const OFFLINE = "Sem conexão. Confere a internet e tenta de novo."

const EMPTY: PhoneState = {
  userId: null,
  phone: null,
  verified: null,
  confirmation: null,
  preparing: false,
  error: null,
  expired: false,
  promptOpen: false,
}

let state: PhoneState = EMPTY
let loading: Promise<void> | null = null
let loadingFor: string | null = null
let timer: number | null = null

function set(patch: Partial<PhoneState>) {
  state = { ...state, ...patch }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

export function readPhoneState() {
  return state
}

export function serverPhoneState() {
  return EMPTY
}

export function subscribePhoneState(notify: () => void) {
  window.addEventListener(CHANGE_EVENT, notify)
  return () => window.removeEventListener(CHANGE_EVENT, notify)
}

/** Avisa quando o bot confirma o número (o modal mostra um toast e a página se atualiza). */
export function onPhoneConfirmed(listener: () => void) {
  window.addEventListener(CONFIRMED_EVENT, listener)
  return () => window.removeEventListener(CONFIRMED_EVENT, listener)
}

/* Guardar a mensagem na aba */

function save(confirmation: PhoneConfirmation | null) {
  if (!state.userId) return
  try {
    if (confirmation) sessionStorage.setItem(STORAGE_PREFIX + state.userId, JSON.stringify(confirmation))
    else sessionStorage.removeItem(STORAGE_PREFIX + state.userId)
  } catch {
    // Sem armazenamento, vale até recarregar a página.
  }
}

function restore(userId: string): PhoneConfirmation | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_PREFIX + userId) ?? "null") as PhoneConfirmation | null
    return saved && typeof saved.href === "string" && saved.expiresAt > Date.now() ? saved : null
  } catch {
    return null
  }
}

/* Leitura do servidor */

type ServerStatus = { phone: string | null; verified: boolean }

async function fetchStatus(): Promise<ServerStatus | null> {
  const response = await fetch("/api/whatsapp/confirmar", { cache: "no-store" }).catch(() => null)
  if (!response?.ok) return null
  return (await response.json().catch(() => null)) as ServerStatus | null
}

function confirmed(phone: string | null) {
  stopPolling()
  save(null)
  set({ verified: true, phone: phone ?? state.phone, confirmation: null, expired: false, error: null })
  window.dispatchEvent(new Event(CONFIRMED_EVENT))
}

/** Lê o celular e se já foi confirmado. Chamado quando a sessão muda (entrou, saiu, trocou de conta). */
export function loadPhoneStatus(userId: string | null): Promise<void> {
  if (!userId) {
    stopPolling()
    if (state !== EMPTY) set(EMPTY)
    return Promise.resolve()
  }
  if (loading && loadingFor === userId) return loading
  if (state.userId !== userId) {
    stopPolling()
    // Mensagem gerada antes de a sessão carregar (sem conta conhecida) continua valendo.
    const confirmation = (state.userId === null ? state.confirmation : null) ?? restore(userId)
    set({ ...EMPTY, userId, confirmation, promptOpen: state.promptOpen })
    if (confirmation) save(confirmation)
  }
  loadingFor = userId
  loading = (async () => {
    const status = await fetchStatus()
    if (!status || state.userId !== userId) return
    if (status.verified) {
      stopPolling()
      save(null)
      set({ phone: status.phone, verified: true, confirmation: null, expired: false })
    } else {
      set({ phone: status.phone, verified: false })
      if (state.confirmation?.openedAt) startPolling()
    }
  })().finally(() => {
    loading = null
    loadingFor = null
  })
  return loading
}

/** Troca o celular mostrado depois que a pessoa corrige o número na conta. */
export function setPhone(phone: string | null) {
  set({ phone, verified: false })
}

/**
 * Garante uma mensagem pronta e válida. Uma já aberta no WhatsApp continua até vencer: a pessoa pode
 * estar enviando agora.
 */
export async function ensureConfirmation() {
  if (state.preparing || state.verified) return
  const current = state.confirmation
  if (current && current.expiresAt - Date.now() > (current.openedAt ? 0 : MIN_LEFT_MS)) return
  set({ preparing: true, error: null })
  try {
    const response = await fetch("/api/whatsapp/confirmar", { method: "POST", headers: { "Content-Type": "application/json" } })
    const body = (await response.json().catch(() => ({}))) as {
      code?: string
      text?: string
      href?: string
      expiresAt?: string
      error?: string
    }
    if (!response.ok || !body.code || !body.href || !body.text) {
      set({ preparing: false, error: body.error ?? "Não deu para preparar a mensagem agora. Tenta de novo." })
      return
    }
    const confirmation: PhoneConfirmation = {
      code: body.code,
      text: body.text,
      href: body.href,
      expiresAt: body.expiresAt ? Date.parse(body.expiresAt) : Date.now() + 30 * 60_000,
      openedAt: null,
    }
    save(confirmation)
    set({ preparing: false, confirmation })
  } catch {
    set({ preparing: false, error: OFFLINE })
  }
}

/** A pessoa tocou para abrir o WhatsApp: começa a esperar o bot. */
export function markOpened() {
  const current = state.confirmation
  if (!current) return
  const confirmation = { ...current, openedAt: Date.now() }
  save(confirmation)
  set({ confirmation, expired: false })
  startPolling()
}

/* Espera pelo bot */

async function check() {
  const current = state.confirmation
  if (!current || state.verified) return stopPolling()
  if (Date.now() > current.expiresAt) {
    stopPolling()
    save(null)
    set({ confirmation: null, expired: true })
    return
  }
  const status = await fetchStatus()
  if (status?.verified) confirmed(status.phone)
}

// Voltar do WhatsApp para o site é o momento em que a confirmação costuma ter acabado de chegar.
function onVisible() {
  if (document.visibilityState === "visible") void check()
}

function startPolling() {
  if (timer !== null) return
  timer = window.setInterval(() => void check(), POLL_MS)
  document.addEventListener("visibilitychange", onVisible)
  window.addEventListener("focus", onVisible)
}

function stopPolling() {
  if (timer === null) return
  window.clearInterval(timer)
  timer = null
  document.removeEventListener("visibilitychange", onVisible)
  window.removeEventListener("focus", onVisible)
}

/* Modal */

export function openConfirmPrompt() {
  set({ promptOpen: true })
}

export function setPromptOpen(promptOpen: boolean) {
  if (state.promptOpen !== promptOpen) set({ promptOpen })
}
