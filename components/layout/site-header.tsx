"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { AccountButton } from "@/components/auth/account-button"
import { DonationButton } from "@/components/donate/donation-dialog"
import { Logo, Wordmark } from "@/components/brand/logo"
import { Button } from "@/components/ui/button"
import { ChevronRight } from "lucide-react"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { LayoutGridIcon } from "@/components/icons/layout-grid"

export function SiteHeader() {
  const pathname = usePathname()
  const creating = pathname.startsWith("/criar")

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
            <Button asChild className="h-11 px-4 sm:px-5">
              <Link href="/criar">
                <span className="sm:hidden">Criar</span>
                <span className="hidden sm:inline">Criar figurinha</span>
                <ChevronRight aria-hidden="true" />
              </Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  )
}
