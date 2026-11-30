"use client"

import { useEffect, useState } from "react"
import { usePathname } from "next/navigation"
import { Coffee, X } from "lucide-react"
import { DonationDialog } from "@/components/donate/donation-dialog"

const DISMISS_KEY = "figsom-coffee-bubble"
const BUBBLE_DELAY_MS = 8000

/**
 * Botão redondo fixo no canto, como o widget do Buy Me a Coffee. O balão "Curtiu?" aparece uma vez por
 * sessão. Fica fora do editor, que já tem a barra de exportar no rodapé e convida para o café no fim.
 */
export function CoffeeWidget() {
  const pathname = usePathname()
  const [bubble, setBubble] = useState(false)
  const hidden = pathname.startsWith("/criar")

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
      className="fixed right-4 z-30 flex flex-col items-end gap-2 sm:right-6"
      style={{ bottom: "calc(max(1rem, env(safe-area-inset-bottom)) + var(--cookie-offset, 0px))" }}
    >
      {bubble ? (
        <div className="relative max-w-56 rounded-2xl rounded-br-sm bg-white py-3 pr-9 pl-4 text-sm leading-snug text-[#111B21] shadow-[0_12px_32px_-12px_rgba(17,27,33,0.45)] ring-1 ring-black/5">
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
      <DonationDialog>
        <button
          type="button"
          aria-label="Pague um café"
          onClick={dismiss}
          className="grid size-14 place-items-center rounded-full bg-[#103928] text-white shadow-[0_12px_28px_-10px_rgba(16,57,40,0.8)] transition-transform hover:scale-105"
        >
          <Coffee className="size-6" />
        </button>
      </DonationDialog>
    </div>
  )
}
