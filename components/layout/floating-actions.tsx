"use client"

import { usePathname } from "next/navigation"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { ArrowUpIcon } from "@/components/icons/arrow-up"
import { useScrolled } from "@/hooks/use-scrolled"
import { cn } from "@/lib/utils"

/** Fora do editor e das telas de login, onde o botão cobriria o de enviar no celular. */
function hasFloatingBar(pathname: string) {
  return !(pathname.startsWith("/criar") || pathname === "/entrar" || pathname === "/cadastro")
}

/** "Voltar ao topo", que aparece depois que a página rola. No celular, fica acima da barra de navegação. */
export function FloatingActions() {
  const pathname = usePathname()
  const scrolled = useScrolled()
  if (!hasFloatingBar(pathname)) return null

  return (
    <div
      data-testid="floating-actions"
      // Escondido com visibility (não só opacidade) enquanto a página está no topo: assim o botão não conta como troca
      // de layout quando o aviso de cookies muda o --cookie-offset.
      className={cn(
        "pointer-events-none fixed inset-x-0 z-30 flex items-center justify-end gap-3 px-4 transition-[visibility] duration-300 max-lg:mb-20 sm:px-6",
        scrolled ? "visible" : "invisible",
      )}
      style={{ bottom: "calc(max(1rem, env(safe-area-inset-bottom)) + var(--cookie-offset, 0px))" }}
    >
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
