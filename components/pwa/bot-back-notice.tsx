"use client"

import { usePathname } from "next/navigation"
import { useSyncExternalStore } from "react"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { useBotDown } from "@/hooks/use-bot-down"
import { useNeedsPhoneConfirm } from "@/hooks/use-phone-status"
import { BOT_BACK_KEY, botBackActive } from "@/lib/bot-back"

const HIDDEN_PATHS = ["/entrar", "/cadastro", "/esqueci-senha", "/redefinir-senha"]

const listeners = new Set<() => void>()

function subscribe(notify: () => void) {
  listeners.add(notify)
  return () => void listeners.delete(notify)
}

/** Fechada ou passada a data. */
function hidden() {
  if (!botBackActive()) return true
  try {
    return localStorage.getItem(BOT_BACK_KEY) === "1"
  } catch {
    return false
  }
}

function dismiss() {
  try {
    localStorage.setItem(BOT_BACK_KEY, "1")
  } catch {
    // Sem armazenamento, a faixa volta ao recarregar.
  }
  for (const notify of listeners) notify()
}

/**
 * Faixa verde até BOT_BACK_UNTIL (lib/bot-back.ts): o bot voltou, com número novo. Quem ainda não ativou o WhatsApp
 * vê no lugar dela a faixa de ativação, que nesses dias também fala do número novo (uma faixa por pessoa).
 */
export function BotBackNotice() {
  // No servidor, sempre visível: vem no HTML e não empurra a página ao surgir. Quem fechou, ou passada a data, não
  // chega a ver: lib/early-flags.ts marca o <html> antes da pintura (a data não pode ser lida na pré-renderização).
  const isHidden = useSyncExternalStore(subscribe, hidden, () => false)
  const down = useBotDown()
  const needsConfirm = useNeedsPhoneConfirm()
  const pathname = usePathname()
  if (isHidden || down || needsConfirm || HIDDEN_PATHS.includes(pathname)) return null
  return (
    <div role="status" data-testid="bot-back-notice" data-bot-back-notice="" className="border-b border-[#103928]/10 bg-[#D9FDD3] text-[#103928]">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2 text-sm leading-snug">
        <WhatsappIcon className="size-5 shrink-0 text-[#1DAA61]" />
        <p className="min-w-0 flex-1">
          <strong>O bot voltou, com número novo.</strong>{" "}
          <span className="hidden sm:inline">Já dá para pedir suas figurinhas de novo.</span>
        </p>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Fechar aviso"
          className="grid size-10 shrink-0 touch-manipulation place-items-center rounded-full text-lg outline-none hover:bg-[#103928]/8 focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
        >
          ×
        </button>
      </div>
    </div>
  )
}
