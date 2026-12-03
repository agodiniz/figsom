import { isIOSDevice } from "@/lib/export-plan"

export type InstallMode = "none" | "native" | "ios"

/** Evento do Chrome, Edge e Samsung Internet. Ainda não está nos tipos do TypeScript. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>
}

declare global {
  interface Window {
    __figsomInstall?: InstallPromptEvent | null
  }
}

const STORAGE_KEY = "figsom-install"
const CHANGE_EVENT = "figsom:install"
/** Depois de "Agora não", o convite espera uma semana. */
export const INSTALL_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000

/**
 * Vai embutido no HTML: o navegador dispara o evento uma vez só e pode ser antes de o React carregar.
 * O preventDefault troca o aviso do Chrome pelo convite do site.
 */
export const INSTALL_CAPTURE_SCRIPT = `window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__figsomInstall=e;window.dispatchEvent(new Event("${CHANGE_EVENT}"))})`

let dismissed = false
/** Aberto pelo botão do rodapé: mostra o convite mesmo adiado. */
let requested = false

function isSnoozed() {
  if (dismissed) return true
  try {
    const at = Number(localStorage.getItem(STORAGE_KEY))
    return at > 0 && Date.now() - at < INSTALL_SNOOZE_MS
  } catch {
    return false
  }
}

export function isInstalled() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

/** O navegador de dentro do Instagram, Facebook e TikTok não oferece "Adicionar à Tela de Início". */
export function isInAppBrowser(userAgent: string) {
  return /Instagram|FBAN|FBAV|TikTok|musical_ly|BytedanceWebview/i.test(userAgent)
}

/** Como dá para instalar aqui, mesmo com o convite adiado. */
export function readInstallOffer(): InstallMode {
  if (isInstalled()) return "none"
  if (window.__figsomInstall) return "native"
  // O iPhone não tem pedido de instalação: só dá para explicar o caminho.
  return isIOSDevice() && !isInAppBrowser(navigator.userAgent) ? "ios" : "none"
}

export function readInstallMode(): InstallMode {
  const offer = readInstallOffer()
  if (offer === "none" || requested) return offer
  return isSnoozed() ? "none" : offer
}

/** Reabre o convite quando a pessoa pede, depois de ter fechado. */
export function openInstall() {
  requested = true
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

export function subscribeInstall(notify: () => void) {
  const onInstalled = () => {
    window.__figsomInstall = null
    dismissInstall()
  }
  window.addEventListener(CHANGE_EVENT, notify)
  window.addEventListener("storage", notify)
  window.addEventListener("appinstalled", onInstalled)
  return () => {
    window.removeEventListener(CHANGE_EVENT, notify)
    window.removeEventListener("storage", notify)
    window.removeEventListener("appinstalled", onInstalled)
  }
}

export function dismissInstall() {
  dismissed = true
  requested = false
  try {
    localStorage.setItem(STORAGE_KEY, String(Date.now()))
  } catch {
    // Sem armazenamento, vale só até fechar a página.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

/** Precisa sair do toque no botão. O evento só serve uma vez. */
export async function promptInstall() {
  const event = window.__figsomInstall
  window.__figsomInstall = null
  try {
    await event?.prompt()
  } finally {
    dismissInstall()
  }
}
