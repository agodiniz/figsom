"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { DonationButton } from "@/components/donate/donation-dialog"
import { Logo } from "@/components/brand/logo"
import { Button } from "@/components/ui/button"

export function SiteHeader() {
  const pathname = usePathname()
  const creating = pathname.startsWith("/criar")

  return (
    <header className="sticky top-0 z-40 border-b border-black/5 bg-[#FAFAFA]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
        <Link href="/" className="flex min-w-0 items-center gap-2" aria-label="FigSom, início">
          <Logo />
          <span className="truncate text-lg font-semibold tracking-tight">FigSom</span>
        </Link>
        <div className="ml-auto flex items-center gap-2">
          <DonationButton />
          {creating ? (
            <Button asChild variant="outline" className="h-11 bg-white px-3">
              <Link href="/">Galeria</Link>
            </Button>
          ) : (
            <Button asChild className="h-11 bg-[#25D366] px-3 text-[#111B21] hover:bg-[#1ebe5d] sm:px-4">
              <Link href="/criar">
                <span className="sm:hidden">Criar</span>
                <span className="hidden sm:inline">Criar figurinha</span>
              </Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  )
}
