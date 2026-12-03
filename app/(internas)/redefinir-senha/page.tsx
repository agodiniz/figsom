import type { Metadata } from "next"
import { Suspense } from "react"
import { ResetPasswordForm } from "@/components/auth/password-reset"
import { Logo } from "@/components/brand/logo"

export const metadata: Metadata = {
  title: "Nova senha · Figurinhas com áudio",
  robots: { index: false },
  referrer: "no-referrer",
}

/** Destino do link do e-mail: o Better Auth confere o token e manda para cá com ?token= ou ?error=INVALID_TOKEN. */
export default function RedefinirSenhaPage({ searchParams }: PageProps<"/redefinir-senha">) {
  return (
    <div className="mx-auto w-full max-w-sm py-6 sm:py-14">
      <div className="mb-6 flex flex-col items-center gap-2 text-center sm:mb-8 sm:gap-3">
        <Logo className="size-10 sm:size-12" />
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Criar nova senha</h1>
        <p className="text-sm text-[#111B21]/70 sm:text-base">Depois de salvar, entre de novo com a senha nova.</p>
      </div>
      <Suspense fallback={<div className="h-48 animate-pulse rounded-[1.75rem] bg-[#111B21]/8" />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function Form({ searchParams }: { searchParams: PageProps<"/redefinir-senha">["searchParams"] }) {
  const params = await searchParams
  const token = typeof params.token === "string" && /^[A-Za-z0-9_-]{8,200}$/.test(params.token) ? params.token : null
  return <ResetPasswordForm token={token} invalid={params.error !== undefined} />
}
