"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { AccountButton } from "@/components/auth/account-button"
import { DonationButton } from "@/components/donate/donation-dialog"
import { Logo, Wordmark } from "@/components/brand/logo"
import { Button } from "@/components/ui/button"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { AudioLinesIcon } from "@/components/icons/audio-lines"
import { ClapIcon } from "@/components/icons/clap"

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
                <AnimatedIcon icon={ClapIcon} size={16} />
              </Link>
            </Button>
          ) : (
            // No celular, criar fica no hero e na barra de baixo; o topo fica só com a marca e o avatar.
            <Button asChild className="hidden h-11 px-5 sm:inline-flex">
              <Link href="/criar">
                Criar figurinha
                <AnimatedIcon icon={AudioLinesIcon} size={16} />
              </Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  )
}
