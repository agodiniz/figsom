import { Suspense } from "react"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { AuthForm } from "@/components/auth/auth-form"
import { WhatsappEntryButton } from "@/components/auth/whatsapp-entry-button"
import { Logo } from "@/components/brand/logo"
import { getCurrentUser } from "@/lib/auth"
import { publicConfig } from "@/lib/public-config"
import { INVITE_COOKIE, inviterNameByCode } from "@/lib/invites"
import { safeReturnPath } from "@/lib/return-path"
import { redirectForSession, sessionEntryPath } from "@/lib/session-entry"
import { formatPhone } from "@/lib/signup-rules"
import { whatsappEntryEnabled } from "@/lib/whatsapp-entry"
import { linkPhone, WHATSAPP_LINK_COOKIE } from "@/lib/whatsapp-link"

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
  if (await getCurrentUser()) redirect(redirectForSession(returnTo))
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
  // Veio pelo link de um toque do bot: o celular vem preenchido e a conta nasce com o WhatsApp confirmado.
  if (params.whatsapp === "1") {
    const token = (await cookies()).get(WHATSAPP_LINK_COOKIE)?.value
    const phone = token ? await linkPhone(token).catch(() => null) : null
    if (phone) {
      const shown = formatPhone(phone)
      return (
        <div className="grid gap-5">
          <p role="status" className="rounded-2xl bg-[#E6FFDA] px-4 py-3 text-center text-sm leading-relaxed text-[#103928]">
            {mode === "cadastro" ? (
              <>
                Seu WhatsApp <strong className="font-semibold">{shown}</strong> já fica confirmado ao criar a conta, sem
                código.
              </>
            ) : (
              <>
                Entre na sua conta: se o celular dela for <strong className="font-semibold">{shown}</strong>, este
                WhatsApp fica confirmado na volta.
              </>
            )}
          </p>
          <AuthForm
            mode={mode}
            returnTo={returnTo}
            initialPhone={mode === "cadastro" ? shown : undefined}
            whatsappLink
          />
        </div>
      )
    }
  }
  // Veio por um convite: o link /convite/<código> ou uma figurinha compartilhada com ?c=<código> (cookie).
  const inviteCode = mode === "cadastro" ? (await cookies()).get(INVITE_COOKIE)?.value : undefined
  if (mode === "cadastro" && (inviteCode || params.convite === "1")) {
    const inviter = inviteCode ? await inviterNameByCode(inviteCode).catch(() => null) : null
    // Quanto a conta confirmada manda por dia, contra quem não tem conta.
    const { envios } = await publicConfig()
    return (
      <div className="grid gap-5">
        <p role="status" className="rounded-2xl bg-[#E6FFDA] px-4 py-3 text-center text-sm leading-relaxed text-[#103928]">
          {inviter ? (
            <>
              <strong className="font-semibold">{inviter}</strong> te convidou!
            </>
          ) : (
            "Você recebeu um convite!"
          )}{" "}
          Crie a conta com o celular do seu WhatsApp e confirme o número no nosso bot
          {envios.comConta > envios.semConta ? (
            <>
              {" "}
              para mandar <strong className="font-semibold">{envios.comConta} figurinhas grátis por dia</strong>
            </>
          ) : null}
          .
        </p>
        <AuthForm mode={mode} returnTo={returnTo} />
      </div>
    )
  }
  if (!whatsappEntryEnabled()) return <AuthForm mode={mode} returnTo={returnTo} />
  return (
    <>
      <WhatsappEntryButton destination={sessionEntryPath(returnTo ?? "/")} />
      <AuthForm mode={mode} returnTo={returnTo} secondary />
    </>
  )
}
