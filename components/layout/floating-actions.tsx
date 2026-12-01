"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { ArrowUpIcon } from "@/components/icons/arrow-up"
import { AudioLinesIcon } from "@/components/icons/audio-lines"
import { useScrolled } from "@/hooks/use-scrolled"
import { cn } from "@/lib/utils"

/** Fora do editor e das telas de login, onde a barra cobriria o botão de enviar no celular. */
export function hasFloatingBar(pathname: string) {
  return !(pathname.startsWith("/criar") || pathname === "/entrar" || pathname === "/cadastro")
}

/**
 * Barra fixa no rodapé que aparece depois que a página rola: só na home e no celular, "Criar figurinha" de
 * borda a borda (no topo, o hero já leva ao editor) e, em qualquer tela, o "voltar ao topo" na ponta.
 */
export function FloatingActions() {
  const pathname = usePathname()
  const scrolled = useScrolled()
  if (!hasFloatingBar(pathname)) return null
  const isHome = pathname === "/"

  return (
    <div
      data-testid="floating-actions"
      className="pointer-events-none fixed inset-x-0 z-30 flex items-center justify-end gap-3 px-4 sm:px-6"
      style={{ bottom: "calc(max(1rem, env(safe-area-inset-bottom)) + var(--cookie-offset, 0px))" }}
    >
      {isHome ? (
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
      ) : null}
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
  )
}

/** Entra subindo quando a página rola; no topo some sem ocupar o toque nem o foco (o `inert` cuida disso). */
function reveal(visible: boolean) {
  return cn(
    "transition-[opacity,translate] duration-300 ease-out motion-reduce:transition-none",
    visible ? "pointer-events-auto translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0",
  )
}
