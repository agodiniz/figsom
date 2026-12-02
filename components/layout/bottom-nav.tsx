"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { AudioLinesIcon } from "@/components/icons/audio-lines"
import { hasFloatingBar } from "@/components/layout/floating-actions"
import { NAV_ITEMS } from "@/components/layout/nav-items"

/**
 * Navegação do celular: dois destinos de cada lado e "Criar" no meio, ao alcance do polegar. Some no editor e
 * no login, onde cobriria o botão principal. No desktop, os links ficam no topo. O respiro mínimo embaixo livra
 * os nomes da barra nativa do iPhone mesmo quando a área segura vem zerada.
 */
export function BottomNav() {
  const pathname = usePathname()
  if (!hasFloatingBar(pathname)) return null
  return (
    <nav
      aria-label="Principal"
      data-testid="bottom-nav"
      className="fixed inset-x-0 z-40 border-t border-[#111B21]/10 bg-[#FCF5EB]/95 backdrop-blur-md lg:hidden"
      style={{ bottom: "var(--cookie-offset, 0px)", paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
    >
      <ul className="mx-auto grid h-16 max-w-lg grid-cols-5">
        {NAV_ITEMS.slice(0, 2).map((item) => (
          <NavItem key={item.href} item={item} active={item.match(pathname)} />
        ))}
        <li>
          <Link
            href="/criar"
            className="relative flex h-full touch-manipulation flex-col items-center justify-end gap-1 pb-2 text-[11px] font-bold text-[#103928] outline-none focus-visible:underline"
          >
            {/* O centro do círculo fica sobre a linha de cima da barra. */}
            <span className="absolute -top-px left-1/2 grid -translate-x-1/2 -translate-y-1/2 size-13 place-items-center rounded-full bg-[#25D366] text-[#111B21] shadow-[0_8px_20px_-8px_rgba(16,57,40,0.7)] ring-4 ring-[#FCF5EB]">
              <AnimatedIcon icon={AudioLinesIcon} size={24} />
            </span>
            Criar
          </Link>
        </li>
        {NAV_ITEMS.slice(2).map((item) => (
          <NavItem key={item.href} item={item} active={item.match(pathname)} />
        ))}
      </ul>
    </nav>
  )
}

function NavItem({ item, active }: { item: (typeof NAV_ITEMS)[number]; active: boolean }) {
  return (
    <li>
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={`flex h-full touch-manipulation flex-col items-center justify-end gap-1 pb-2 text-[11px] font-semibold outline-none transition-colors focus-visible:underline ${
          active ? "text-[#103928]" : "text-[#111B21]/60"
        }`}
      >
        <span
          className={`grid h-8 w-14 place-items-center rounded-full transition-colors ${active ? "bg-[#D9F7C8] text-[#103928]" : ""}`}
        >
          <AnimatedIcon icon={item.icon} size={22} />
        </span>
        {item.label}
      </Link>
    </li>
  )
}
