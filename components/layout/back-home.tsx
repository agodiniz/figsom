"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { ChevronLeftIcon } from "@/components/icons/chevron-left"
import { authClient } from "@/lib/auth-client"
import { SESSION_ENTRY } from "@/lib/session-entry"

/**
 * Voltar para o início, no topo das páginas de app/(internas).
 * Sem sessão, o início é a landing (/). Com sessão, é /criar. Em /criar o link some: navegar de novo
 * recarregaria o editor e perderia o vídeo. No perfil (/perfil...) também some: ele tem o próprio voltar, como no X. Enquanto a sessão carrega, o href fica / (igual ao HTML do servidor).
 */
export function BackHome() {
  const pathname = usePathname()
  const { data: session, isPending } = authClient.useSession()
  const creating = pathname.startsWith("/criar")
  if (session && creating) return null
  if (pathname === "/perfil" || pathname.startsWith("/perfil/")) return null
  // O cadastro pelo WhatsApp tem o próprio "Voltar" (volta para a figurinha, não para o início).
  if (pathname.startsWith("/cadastro/whatsapp")) return null

  return (
    <Link
      href={session ? SESSION_ENTRY : "/"}
      onClick={(event) => {
        // Sessão ainda carregando em /criar: não sai da página, senão o editor esvazia se a pessoa estiver logada.
        if (creating && isPending) event.preventDefault()
      }}
      className="mt-3 -mb-2 -ml-2 inline-flex h-11 items-center gap-1 rounded-full px-2 text-sm font-semibold text-[#008069] hover:bg-[#008069]/8"
    >
      <AnimatedIcon icon={ChevronLeftIcon} size={16} />
      Voltar ao início
    </Link>
  )
}
