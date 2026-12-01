"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { AccountButton } from "@/components/auth/account-button"
import { DonationButton } from "@/components/donate/donation-dialog"
import { Logo, Wordmark } from "@/components/brand/logo"
import { hasFloatingBar } from "@/components/donate/coffee-widget"
import { Button } from "@/components/ui/button"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { LayoutGridIcon } from "@/components/icons/layout-grid"
import { PlusIcon } from "@/components/icons/plus"
import { useScrolled } from "@/hooks/use-scrolled"
import { cn } from "@/lib/utils"

export function SiteHeader() {
  const pathname = usePathname()
  const creating = pathname.startsWith("/criar")
  // No celular, depois de rolar, "Criar figurinha" desce para a barra de baixo: um só botão de criar por vez.
  const createBelow = useScrolled() && hasFloatingBar(pathname)

  return (
    <header className="sticky top-0 z-40 border-b border-[#111B21]/10 bg-[#FCF5EB]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
        <Link href="/" className="flex min-w-0 items-center gap-2" aria-label="Figurinhas com áudio, início">
          <Logo />
          <Wordmark className="truncate text-base sm:text-lg" />
        </Link>
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <AccountButton />
          <DonationButton />
          {creating ? (
            <Button asChild variant="outline" className="h-11 px-4">
              <Link href="/">
                Galeria
                <AnimatedIcon icon={LayoutGridIcon} size={16} />
              </Link>
            </Button>
          ) : (
            <Button asChild className={cn("h-11 px-4 sm:inline-flex sm:px-5", createBelow && "hidden")}>
              <Link href="/criar">
                <span className="sm:hidden">Criar</span>
                <span className="hidden sm:inline">Criar figurinha</span>
                <AnimatedIcon icon={PlusIcon} size={16} />
              </Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  )
}
