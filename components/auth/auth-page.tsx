import { Suspense } from "react"
import { redirect } from "next/navigation"
import { AuthForm } from "@/components/auth/auth-form"
import { Logo } from "@/components/brand/logo"
import { getCurrentUser } from "@/lib/auth"
import { ACCOUNT_EXTRA_PER_DAY } from "@/lib/free-quota"
import { safeReturnPath } from "@/lib/return-path"

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>

const COPY = {
  entrar: { title: "Entrar", lead: "Seus pacotes de figurinhas te esperam." },
  cadastro: {
    title: "Criar conta",
    lead: "Monte pacotes com suas figurinhas e receba todas de uma vez no WhatsApp. Leva menos de um minuto.",
  },
} as const

export function AuthPage({ mode, searchParams }: { mode: "entrar" | "cadastro"; searchParams: SearchParams }) {
  const copy = COPY[mode]
  return (
    <div className="mx-auto w-full max-w-sm py-6 sm:py-14">
      <div className="mb-6 flex flex-col items-center gap-2 text-center sm:mb-8 sm:gap-3">
        <Logo className="size-10 sm:size-12" />
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{copy.title}</h1>
        <p className="text-sm text-[#111B21]/70 sm:text-base">{copy.lead}</p>
      </div>
      <Suspense fallback={<AuthForm mode={mode} />}>
        <AuthFormForRequest mode={mode} searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

/** Quem já entrou vai direto para onde ia. */
async function AuthFormForRequest({ mode, searchParams }: { mode: "entrar" | "cadastro"; searchParams: SearchParams }) {
  const params = await searchParams
  const raw = Array.isArray(params.volta) ? params.volta[0] : params.volta
  const returnTo = safeReturnPath(raw) ?? undefined
  if (await getCurrentUser()) redirect(returnTo ?? "/pacotes")
  if (mode === "entrar" && params.senha === "nova") {
    return (
      <div className="grid gap-5">
        <p role="status" className="rounded-2xl bg-[#E6FFDA] px-4 py-3 text-center text-sm text-[#103928]">
          Senha nova salva. Entre com ela.
        </p>
        <AuthForm mode={mode} returnTo={returnTo} />
      </div>
    )
  }
  if (mode === "cadastro" && params.convite === "1") {
    const extra = ACCOUNT_EXTRA_PER_DAY
    return (
      <div className="grid gap-5">
        <p role="status" className="rounded-2xl bg-[#E6FFDA] px-4 py-3 text-center text-sm leading-relaxed text-[#103928]">
          Você foi convidado! Crie a conta com o celular do seu WhatsApp e confirme o número no nosso bot
          {extra > 0 ? (
            <>
              {" "}
              para ganhar <strong className="font-semibold">+{extra} figurinhas grátis por dia</strong>
            </>
          ) : null}
          .
        </p>
        <AuthForm mode={mode} returnTo={returnTo} />
      </div>
    )
  }
  return <AuthForm mode={mode} returnTo={returnTo} />
}
