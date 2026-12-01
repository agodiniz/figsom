"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Package, LogOut, UserRound } from "lucide-react"
import { Button } from "@/components/ui/button"
import { authClient } from "@/lib/auth-client"

/** No cabeçalho: "Entrar" para visitantes, "Pacotes" para quem já entrou. */
export function AccountButton() {
  const { data, isPending } = authClient.useSession()
  const pathname = usePathname()
  if (isPending) return <span className="size-11 shrink-0" aria-hidden="true" />
  if (!data) {
    if (pathname === "/entrar" || pathname === "/cadastro") return null
    return (
      <Button asChild variant="ghost" className="h-11 px-3">
        <Link href={`/entrar?volta=${encodeURIComponent(pathname)}`} aria-label="Entrar">
          <UserRound className="size-5" aria-hidden="true" />
          <span className="hidden sm:inline">Entrar</span>
        </Link>
      </Button>
    )
  }
  const active = pathname.startsWith("/pacotes")
  return (
    <Button asChild variant={active ? "secondary" : "ghost"} className="h-11 px-3">
      <Link href="/pacotes" aria-label="Meus pacotes" aria-current={active ? "page" : undefined}>
        <Package className="size-5" aria-hidden="true" />
        <span className="hidden sm:inline">Pacotes</span>
      </Link>
    </Button>
  )
}

export function SignOutButton() {
  const router = useRouter()
  async function signOut() {
    await authClient.signOut().catch(() => undefined)
    router.replace("/")
    router.refresh()
  }
  return (
    <Button type="button" variant="ghost" className="h-11 px-4" onClick={signOut}>
      <LogOut aria-hidden="true" />
      Sair
    </Button>
  )
}
