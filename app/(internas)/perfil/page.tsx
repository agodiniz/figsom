import type { Metadata } from "next"
import { Suspense } from "react"
import { redirect } from "next/navigation"
import { ProfileSettings } from "@/components/profile/profile-settings"
import { getCurrentUser } from "@/lib/auth"
import { displayName } from "@/lib/comments"
import { myHandle } from "@/lib/profiles-db"
import { safeErrorMessage } from "@/lib/sanitize"

// Página privada: lê a sessão e o perfil na hora do pedido.
export const instant = false

export const metadata: Metadata = {
  title: "Meu perfil · Figurinhas com áudio",
  robots: { index: false },
}

/** Ativar o perfil público (sql/034_profiles_follows.sql): com ele, as figurinhas mostram quem fez e dá para seguir. */
export default function MeuPerfilPage() {
  return (
    <div className="mx-auto max-w-xl py-6">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Meu perfil</h1>
      <p className="mt-2 text-[#111B21]/70">
        Com o perfil ativado, suas figurinhas públicas mostram o seu @apelido e as pessoas podem te seguir. Sem ele,
        suas figurinhas continuam anônimas no feed.
      </p>
      <Suspense fallback={<div className="mt-6 h-56 animate-pulse rounded-[2rem] bg-[#111B21]/8" />}>
        <Settings />
      </Suspense>
    </div>
  )
}

async function Settings() {
  const user = await getCurrentUser()
  if (!user) redirect("/entrar?volta=%2Fperfil")
  let handle: string | null
  try {
    handle = await myHandle(user.id)
  } catch (error) {
    console.error("profile page failed", safeErrorMessage(error))
    return (
      <p role="alert" className="mt-6 rounded-2xl bg-[#FCF5EB] p-4 text-sm">
        Não deu para carregar o seu perfil agora. Atualize a página.
      </p>
    )
  }
  return (
    <div className="mt-6">
      <ProfileSettings handle={handle} name={displayName(user.name)} />
    </div>
  )
}
