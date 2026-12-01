"use client"

import { useEffect, useState } from "react"
import { usePathname } from "next/navigation"
import Link from "next/link"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { ArrowUpIcon } from "@/components/icons/arrow-up"
import { CoffeeIcon } from "@/components/icons/coffee"
import { AudioLinesIcon } from "@/components/icons/audio-lines"
import { XIcon } from "@/components/icons/x"
import { DonationDialog } from "@/components/donate/donation-dialog"
import { useScrolled } from "@/hooks/use-scrolled"
import { cn } from "@/lib/utils"

const DISMISS_KEY = "figsom-coffee-bubble"
const BUBBLE_DELAY_MS = 8000

/**
 * Botão redondo fixo no canto, como o widget do Buy Me a Coffee. Depois que a página rola, aparecem ao lado
 * dele o "voltar ao topo" (na ponta) e, no celular, o "Criar figurinha" (no topo, o cabeçalho e o hero já levam ao editor).
 * O balão "Curtiu?" aparece uma vez por sessão. Fica fora do editor, que já tem a barra de exportar no rodapé e convida para o café no fim.
 */
/** Fora do editor e das telas de login, onde a barra cobriria o botão de enviar no celular. */
export function hasFloatingBar(pathname: string) {
  return !(pathname.startsWith("/criar") || pathname === "/entrar" || pathname === "/cadastro")
}

export function CoffeeWidget() {
  const pathname = usePathname()
  const [bubble, setBubble] = useState(false)
  const scrolled = useScrolled()
  const hidden = !hasFloatingBar(pathname)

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
            <AnimatedIcon icon={XIcon} size={16} />
          </button>
        </div>
      ) : null}
      <div className="flex w-full items-center justify-end gap-3">
        {/* No celular, depois de rolar, "Criar figurinha" fica à mão, da borda até os botões redondos. */}
        <Link
          href="/criar"
          data-testid="mobile-create"
          inert={!scrolled}
          className={cn(
            "inline-flex h-14 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#25D366] text-base font-semibold text-[#111B21] shadow-[0_12px_28px_-10px_rgba(16,57,40,0.6)] sm:hidden",
            reveal(scrolled),
          )}
        >
          Criar figurinha
          <AnimatedIcon icon={AudioLinesIcon} />
        </Link>
        <DonationDialog>
          <button
            type="button"
            aria-label="Pague um café"
            onClick={dismiss}
            className="pointer-events-auto grid size-14 shrink-0 place-items-center rounded-full bg-[#103928] text-white ring-2 ring-white/25 shadow-[0_12px_28px_-10px_rgba(16,57,40,0.8)] transition-transform hover:scale-105"
          >
            <AnimatedIcon icon={CoffeeIcon} size={24} />
          </button>
        </DonationDialog>
        <button
          type="button"
          data-testid="back-to-top"
          aria-label="Voltar ao topo"
          inert={!scrolled}
          onClick={() =>
            window.scrollTo({
              top: 0,
              behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
            })
          }
          className={cn(
            "grid size-14 shrink-0 place-items-center rounded-full bg-white text-[#111B21] ring-1 ring-[#111B21]/10 shadow-[0_12px_28px_-10px_rgba(17,27,33,0.45)] hover:bg-[#F7F3EC]",
            reveal(scrolled),
          )}
        >
          <AnimatedIcon icon={ArrowUpIcon} size={22} />
        </button>
      </div>
    </div>
  )
}

/** Entra subindo quando a página rola; no topo some sem ocupar o toque nem o foco (o `inert` cuida disso). */
function reveal(visible: boolean) {
  return cn(
    "transition-[opacity,translate] duration-300 ease-out motion-reduce:transition-none",
    visible ? "pointer-events-auto translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0",
  )
}
