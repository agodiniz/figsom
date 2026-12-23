import type { Metadata } from "next"
import { Suspense } from "react"
import { redirect } from "next/navigation"
import { AppEntry } from "@/components/auth/app-entry"
import { Logo } from "@/components/brand/logo"
import { isAppChallenge } from "@/lib/app-session"
import { getCurrentUser } from "@/lib/auth"
import { DEFAULT_NAME, isPlaceholderEmail } from "@/lib/whatsapp-entry"

export const metadata: Metadata = {
  title: "Entrar no app · Figurinhas com áudio",
  robots: { index: false },
}

/** O app nativo abre esta página para entrar na conta. Sem sessão, passa antes por /entrar. */
export default function EntrarAppPage({ searchParams }: PageProps<"/entrar/app">) {
  return (
    <div className="mx-auto w-full max-w-sm py-6 text-center sm:py-14">
      <Logo className="mx-auto mb-6 size-12" />
      <Suspense>
        <ForRequest searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function ForRequest({ searchParams }: Pick<PageProps<"/entrar/app">, "searchParams">) {
  const { desafio } = await searchParams
  if (!isAppChallenge(desafio)) {
    return <p className="text-sm text-[#111B21]/70">Volte ao app e toque em Entrar de novo.</p>
  }
  const volta = `/entrar/app?desafio=${desafio}`
  const user = await getCurrentUser()
  if (!user) redirect(`/entrar?volta=${encodeURIComponent(volta)}`)
  const account = user.name !== DEFAULT_NAME ? user.name : isPlaceholderEmail(user.email) ? "sua conta do WhatsApp" : user.email
  return <AppEntry challenge={desafio} account={account} back={volta} />
}
