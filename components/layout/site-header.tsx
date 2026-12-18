"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { AccountButton } from "@/components/auth/account-button"
import { CreditBadge } from "@/components/credits/credit-badge"
import { Logo, Wordmark } from "@/components/brand/logo"
import { Button } from "@/components/ui/button"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { AudioLinesIcon } from "@/components/icons/audio-lines"
import { OfflineNotice } from "@/components/pwa/offline-notice"
import { SantaHat, StringLights } from "@/components/natal/decor"
import { NAV_ITEMS } from "@/components/layout/nav-items"
import { authClient } from "@/lib/auth-client"
import { SESSION_ENTRY } from "@/lib/session-entry"

export function SiteHeader() {
  const pathname = usePathname()
  const creating = pathname.startsWith("/criar")
  // Os atalhos do topo são da conta: visitante (ou sessão ainda carregando) vê só a marca e o "Entrar".
  const { data: session, isPending } = authClient.useSession()
  const forYou = pathname.startsWith("/inicio")
  // O montador (pen.dev, "2b") e o link de cartão que não existe (pen.dev, "R6") vestem o cabeçalho de Natal.
  // No cartão que existe o cabeçalho fica coberto pela tela cheia.
  const christmas = pathname === "/natal/montar" || pathname.startsWith("/c/")

  return (
    <header className="sticky top-0 z-40 border-b border-[#111B21]/10 bg-[#FCF5EB]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
        <Link
          href={session ? SESSION_ENTRY : "/"}
          onClick={(event) => {
            if (!creating) return
            // Já está criando: a marca não recarrega o editor (perderia o vídeo). Sem sessão confirmada, espera.
            if (session || isPending) {
              event.preventDefault()
              if (session) window.scrollTo({ top: 0, behavior: "smooth" })
            }
          }}
          className="flex min-w-0 items-center gap-2"
          aria-label="Figurinhas com áudio, início"
        >
          <span className="relative shrink-0">
            <Logo />
            {christmas ? <SantaHat /> : null}
          </span>
          <Wordmark className="truncate text-base sm:text-lg" />
        </Link>
        {session ? (
          <nav aria-label="Principal" className="ml-4 hidden items-center gap-1 lg:flex">
            <Link
              href="/inicio"
              aria-current={forYou ? "page" : undefined}
              className={`inline-flex h-10 items-center rounded-full px-3.5 text-sm font-semibold transition-colors ${
                forYou ? "bg-[#D9F7C8] text-[#103928]" : "text-[#111B21]/70 hover:bg-[#111B21]/5 hover:text-[#111B21]"
              }`}
            >
              Para você
            </Link>
            {NAV_ITEMS.map((item) => {
              const active = item.match(pathname)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex h-10 items-center rounded-full px-3.5 text-sm font-semibold transition-colors ${
                    active ? "bg-[#D9F7C8] text-[#103928]" : "text-[#111B21]/70 hover:bg-[#111B21]/5 hover:text-[#111B21]"
                  }`}
                >
                  {item.label}
                </Link>
              )
            })}
          </nav>
        ) : null}
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <CreditBadge />
          <AccountButton />
          {creating ? null : (
            // No celular, criar fica na barra de baixo; o topo fica só com a marca, o saldo e o avatar.
            <Button asChild className="hidden h-11 px-5 lg:inline-flex">
              <Link href="/criar">
                Criar figurinha
                <AnimatedIcon icon={AudioLinesIcon} size={16} />
              </Link>
            </Button>
          )}
        </div>
      </div>
      <OfflineNotice />
      {christmas ? <StringLights className="top-full" /> : null}
    </header>
  )
}
