"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { LogoutIcon } from "@/components/icons/logout"
import { UserIcon } from "@/components/icons/user"
import { authClient } from "@/lib/auth-client"
import { cn } from "@/lib/utils"

/** Até duas iniciais do nome ("Ana Souza" → "AS"); sem nome, a primeira letra do e-mail. */
function initials(name: string | null | undefined, email: string) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean)
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0]?.[0] ?? email[0] ?? "?")
  return letters.toUpperCase()
}

/**
 * No cabeçalho, o lugar da conta é um avatar. Visitante vê o avatar vazio (e "Entrar" no desktop);
 * quem entrou vê a foto ou as iniciais, que levam aos pacotes (onde também ficam o e-mail, o "Sair" e a aba
 * das figurinhas criadas).
 */
export function AccountButton() {
  const { data, isPending } = authClient.useSession()
  const pathname = usePathname()
  if (isPending) return <span className="size-11 shrink-0" aria-hidden="true" />
  if (!data) {
    if (pathname === "/entrar" || pathname === "/cadastro") return null
    return (
      <Link
        href={`/entrar?volta=${encodeURIComponent(pathname)}`}
        aria-label="Entrar"
        className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full p-1 text-sm font-semibold text-[#111B21] transition-colors hover:bg-[#111B21]/5 sm:pr-4"
      >
        <Avatar className="size-9">
          <AvatarFallback className="bg-white text-[#111B21]/70">
            <AnimatedIcon icon={UserIcon} size={18} />
          </AvatarFallback>
        </Avatar>
        <span className="hidden sm:inline">Entrar</span>
      </Link>
    )
  }
  const { user } = data
  const active = pathname.startsWith("/pacotes") || pathname.startsWith("/figurinhas")
  return (
    <Link
      href="/pacotes"
      aria-label={`Minhas figurinhas e pacotes (${user.name || user.email})`}
      title="Minhas figurinhas e pacotes"
      aria-current={pathname === "/pacotes" ? "page" : undefined}
      className="grid size-11 shrink-0 place-items-center rounded-full outline-none transition-colors hover:bg-[#111B21]/5 focus-visible:ring-3 focus-visible:ring-[#25D366]/50"
    >
      <Avatar className={cn("size-9", active && "ring-2 ring-[#25D366] ring-offset-2 ring-offset-[#FCF5EB]")}>
        {user.image ? <AvatarImage src={user.image} alt="" /> : null}
        <AvatarFallback className="bg-[#103928] text-sm font-semibold text-white">
          {initials(user.name, user.email)}
        </AvatarFallback>
      </Avatar>
    </Link>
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
