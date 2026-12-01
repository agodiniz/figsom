"use client"

import { useEffect, useState } from "react"
import { usePathname } from "next/navigation"
import Link from "next/link"
import { Coffee, X } from "lucide-react"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { ChevronRightIcon } from "@/components/icons/chevron-right"
import { DonationDialog } from "@/components/donate/donation-dialog"

const DISMISS_KEY = "figsom-coffee-bubble"
const BUBBLE_DELAY_MS = 8000

/**
 * Botão redondo fixo no canto, como o widget do Buy Me a Coffee; no celular, divide a barra de baixo com
 * "Criar figurinha". O balão "Curtiu?" aparece uma vez por sessão. Fica fora do editor, que já tem a barra de exportar no rodapé e convida para o café no fim.
 */
export function CoffeeWidget() {
  const pathname = usePathname()
  const [bubble, setBubble] = useState(false)
  // Fora do editor e das telas de login, onde a barra cobriria o botão de enviar no celular.
  const hidden = pathname.startsWith("/criar") || pathname === "/entrar" || pathname === "/cadastro"

  useEffect(() => {
    if (hidden || sessionStorage.getItem(DISMISS_KEY)) return
    const timer = window.setTimeout(() => setBubble(true), BUBBLE_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [hidden])

  function dismiss() {
    sessionStorage.setItem(DISMISS_KEY, "1")
    setBubble(false)
  }

  if (hidden) return null

  return (
    <div
      data-testid="coffee-widget"
      className="pointer-events-none fixed inset-x-0 z-30 flex flex-col items-end gap-2 px-4 sm:px-6"
      style={{ bottom: "calc(max(1rem, env(safe-area-inset-bottom)) + var(--cookie-offset, 0px))" }}
    >
      {bubble ? (
        <div className="pointer-events-auto relative max-w-56 rounded-2xl rounded-br-sm bg-white py-3 pr-9 pl-4 text-sm leading-snug text-[#111B21] shadow-[0_12px_32px_-12px_rgba(17,27,33,0.45)] ring-1 ring-black/5">
          <p className="font-semibold">Curtiu as figurinhas?</p>
          <p className="text-[#111B21]/70">Um café de R$ 5 mantém o bot no ar.</p>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Fechar convite"
            className="absolute top-1.5 right-1.5 grid size-7 place-items-center rounded-full text-[#111B21]/50 hover:bg-black/5"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}
      <div className="flex w-full items-center justify-end gap-3">
        {/* No celular, "Criar figurinha" fica sempre à mão, da borda até o botão do café. */}
        <Link
          href="/criar"
          data-testid="mobile-create"
          className="pointer-events-auto inline-flex h-14 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#25D366] text-base font-semibold text-[#111B21] shadow-[0_12px_28px_-10px_rgba(16,57,40,0.6)] sm:hidden"
        >
          Criar figurinha
          <AnimatedIcon icon={ChevronRightIcon} />
        </Link>
        <DonationDialog>
          <button
            type="button"
            aria-label="Pague um café"
            onClick={dismiss}
            className="pointer-events-auto grid size-14 shrink-0 place-items-center rounded-full bg-[#103928] text-white ring-2 ring-white/25 shadow-[0_12px_28px_-10px_rgba(16,57,40,0.8)] transition-transform hover:scale-105"
          >
            <Coffee className="size-6" />
          </button>
        </DonationDialog>
      </div>
    </div>
  )
}
