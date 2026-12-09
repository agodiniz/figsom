import type { Metadata } from "next"
import { Suspense } from "react"
import { redirect } from "next/navigation"
import { ProfileSettings } from "@/components/profile/profile-settings"
import { getCurrentUser } from "@/lib/auth"
import { displayName } from "@/lib/comments"
import { myProfile, type MyProfile } from "@/lib/profiles-db"
import { safeErrorMessage } from "@/lib/sanitize"

// Página privada: lê a sessão e o perfil na hora do pedido.
export const instant = false

export const metadata: Metadata = {
  title: "Editar perfil · Figurinhas com áudio",
  robots: { index: false },
}

/**
 * Editar (ou ativar) o perfil público, no modelo do X (sql/034 e sql/035). Sem perfil, a conta continua anônima no
 * feed e ninguém segue.
 */
export default function MeuPerfilPage() {
  return (
    <div className="mx-auto max-w-2xl pb-6">
      <Suspense fallback={<div className="mt-4 h-72 animate-pulse rounded-[2rem] bg-[#111B21]/8" />}>
        <Editor />
      </Suspense>
    </div>
  )
}

async function Editor() {
  const user = await getCurrentUser()
  if (!user) redirect("/entrar?volta=%2Fperfil%2Feditar")
  let profile: MyProfile | null
  try {
    profile = await myProfile(user.id)
  } catch (error) {
    console.error("profile page failed", safeErrorMessage(error))
    return (
      <p role="alert" className="mt-6 rounded-2xl bg-[#FCF5EB] p-4 text-sm">
        Não deu para carregar o seu perfil agora. Atualize a página.
      </p>
    )
  }
  return (
    <>
      {profile ? null : (
        <p className="mt-4 mb-2 text-[#111B21]/70">
          Com o perfil ativado, suas figurinhas públicas mostram o seu @apelido, você ganha uma página com foto, capa e bio,
          e as pessoas podem te seguir. Sem ele, suas figurinhas continuam anônimas no feed.
        </p>
      )}
      <ProfileSettings profile={profile} name={displayName(user.name)} />
    </>
  )
}
