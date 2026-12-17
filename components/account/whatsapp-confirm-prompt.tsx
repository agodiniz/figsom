"use client"

import { usePathname, useRouter } from "next/navigation"
import { useEffect, useSyncExternalStore } from "react"
import { toast } from "sonner"
import { WhatsappConfirmPanel } from "@/components/account/whatsapp-confirm-panel"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { usePhoneState } from "@/hooks/use-phone-status"
import { authClient } from "@/lib/auth-client"
import { readInstallMode, subscribeInstall, type InstallMode } from "@/lib/install"
import { loadPhoneStatus, onPhoneConfirmed, readPhoneState, setPromptOpen } from "@/lib/phone-status"
import { botNumber } from "@/lib/whatsapp-bot"

const SEEN_KEY = "figsom-whatsapp-aviso"
const SNOOZE_KEY = "figsom-whatsapp-adiado"
/** Depois de "Agora não", o aviso espera 3 dias para abrir sozinho de novo. */
const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000

/**
 * Onde o aviso não abre sozinho: login e cadastro, textos legais, o editor (atrapalharia quem está no meio de
 * uma figurinha) e os Créditos, que já mostram o bloco no topo.
 */
const QUIET_PATHS = ["/entrar", "/cadastro", "/esqueci-senha", "/redefinir-senha", "/termos", "/privacidade", "/cookies", "/remocao", "/creditos"]

function quiet(pathname: string) {
  return QUIET_PATHS.includes(pathname) || pathname.startsWith("/criar")
}

function seenThisSession() {
  try {
    return sessionStorage.getItem(SEEN_KEY) === "1"
  } catch {
    return false
  }
}

function markSeen() {
  try {
    sessionStorage.setItem(SEEN_KEY, "1")
  } catch {
    // Sem armazenamento, pode abrir de novo ao recarregar.
  }
}

function isSnoozed() {
  try {
    const at = Number(localStorage.getItem(SNOOZE_KEY))
    return at > 0 && Date.now() - at < SNOOZE_MS
  } catch {
    return false
  }
}

function snooze() {
  try {
    localStorage.setItem(SNOOZE_KEY, String(Date.now()))
  } catch {
    // Sem armazenamento, vale só para esta aba (o aviso já não abre de novo nesta sessão).
  }
}

/**
 * Aviso logo ao entrar para quem ainda não ativou a conta no WhatsApp: sem confirmar o número, o bot não reconhece a conta.
 * Abre uma vez por sessão, espera 3 dias depois de "Agora não" e cede a vez ao convite de instalar. O menu da
 * conta e os avisos perto dos botões do bot abrem o mesmo modal quando a pessoa pede.
 */
export function WhatsappConfirmPrompt() {
  const { data } = authClient.useSession()
  const userId = data?.user.id ?? null
  const state = usePhoneState()
  const pathname = usePathname()
  const router = useRouter()
  const install = useSyncExternalStore<InstallMode>(subscribeInstall, readInstallMode, () => "none")
  const needed = Boolean(userId && state.userId === userId && state.verified === false)

  useEffect(() => {
    void loadPhoneStatus(userId)
  }, [userId])

  useEffect(() => {
    if (!needed || state.promptOpen || install !== "none" || !botNumber()) return
    if (quiet(pathname) || seenThisSession() || isSnoozed()) return
    markSeen()
    setPromptOpen(true)
  }, [needed, state.promptOpen, install, pathname])

  useEffect(
    () =>
      onPhoneConfirmed(() => {
        router.refresh()
        if (!readPhoneState().promptOpen) toast.success("Conta ativada! Já pode pedir figurinhas no WhatsApp.")
      }),
    [router],
  )

  function close() {
    const current = readPhoneState()
    // Quem já abriu o WhatsApp está no meio da confirmação: fechar não é "agora não".
    if (current.verified === false && !current.confirmation?.openedAt) snooze()
    setPromptOpen(false)
  }

  const open = state.promptOpen && Boolean(userId)
  const done = state.verified === true

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? setPromptOpen(true) : close())}>
      <DialogContent data-testid="whatsapp-confirm-prompt" className="max-h-[calc(100dvh-1.5rem)] gap-4 rounded-3xl [--dialog-pad:--spacing(5)] sm:max-w-md sm:[--dialog-pad:--spacing(6)]">
        <DialogHeader className={done ? "sr-only" : "pr-9 text-left"}>
          <DialogTitle className="text-xl leading-tight font-bold">
            {done ? "Conta ativada" : "Ative sua conta no WhatsApp"}
          </DialogTitle>
          <DialogDescription className="text-[15px] text-[#111B21]/75">
            {done
              ? "Já pode pedir figurinhas no WhatsApp."
              : "Falta um passo: confirmar que este número é seu. Sem isso, o bot não reconhece sua conta. Confirmado, você recebe figurinhas grátis todo dia, com marca d'água. Leva uns 10 segundos e é uma vez só."}
          </DialogDescription>
        </DialogHeader>
        {open ? <WhatsappConfirmPanel onDone={close} /> : null}
        {!done ? (
          <Button type="button" variant="ghost" className="h-11 text-[15px] text-[#111B21]/70" onClick={close}>
            Agora não
          </Button>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
