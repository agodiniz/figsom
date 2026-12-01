"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { LogoutIcon } from "@/components/icons/logout"
import { UserIcon } from "@/components/icons/user"
import { UserCheckIcon } from "@/components/icons/user-check"
import { authClient } from "@/lib/auth-client"

/**
 * No cabeçalho, o lugar da conta: sempre uma pessoa. Visitante vê "Entrar"; quem entrou vê a pessoa com
 * o check, que leva aos pacotes (onde também ficam o e-mail e o "Sair").
 */
export function AccountButton() {
  const { data, isPending } = authClient.useSession()
  const pathname = usePathname()
  if (isPending) return <span className="size-11 shrink-0" aria-hidden="true" />
  if (!data) {
    if (pathname === "/entrar" || pathname === "/cadastro") return null
    return (
      <Button asChild variant="ghost" className="h-11 px-3">
        <Link href={`/entrar?volta=${encodeURIComponent(pathname)}`} aria-label="Entrar">
          <AnimatedIcon icon={UserIcon} />
          <span className="hidden sm:inline">Entrar</span>
        </Link>
      </Button>
    )
  }
  const active = pathname.startsWith("/pacotes")
  return (
    <Button asChild variant={active ? "secondary" : "ghost"} className="h-11 px-3">
      <Link href="/pacotes" aria-label="Meus pacotes" aria-current={active ? "page" : undefined}>
        <AnimatedIcon icon={UserCheckIcon} />
        <span className="hidden sm:inline">Meus pacotes</span>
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
      <AnimatedIcon icon={LogoutIcon} size={16} />
      Sair
    </Button>
  )
}
