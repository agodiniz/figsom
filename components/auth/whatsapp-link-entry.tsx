"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { WhatsappEntryButton } from "@/components/auth/whatsapp-entry-button"
import { ExpiredLinkArt, NumberTakenArt } from "@/components/auth/whatsapp-illustrations"
import { Steps } from "@/components/auth/whatsapp-signup"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { Spinner } from "@/components/icons/spinner"
import { Button } from "@/components/ui/button"
import { track } from "@/lib/analytics"
import { authClient, authErrorMessage } from "@/lib/auth-client"

type Props =
  | { kind: "expired"; signedIn: boolean }
  | {
      /** other: já conectado em uma conta e o número do link é de outra (E4). */
      kind: "ready" | "other"
      phone: string
      needsAdult: boolean
      hasAccount: boolean
      /** Link avulso do bot e o número já tem conta: entrar pede o código do site. */
      askCode: boolean
      destination: string
      haveAccountHref?: string
    }

export function WhatsappLinkEntry(props: Props) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [adult, setAdult] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (props.kind === "expired") {
    return (
      <div className="grid gap-5" data-testid="whatsapp-link-expired">
        <ExpiredLinkArt className="mx-auto w-56" />
        <div className="grid gap-2 text-center">
          <h1 className="text-2xl font-bold tracking-tight">Esse link venceu</h1>
          <p className="text-sm leading-relaxed text-[#111B21]/70">
            Gere um código novo para entrar. Se você criou uma figurinha, ela continua publicada.
          </p>
        </div>
        <Steps />
        <p className="text-center text-xs text-[#111B21]/60">O link vale por 30 minutos e só funciona uma vez.</p>
        {props.signedIn ? (
          <Button asChild className="h-12 w-full text-base">
            <Link href="/criar">Criar figurinha</Link>
          </Button>
        ) : (
          <>
            <WhatsappEntryButton destination="/criar" place="link_vencido" divider={false} label="Gerar novo código" />
            <Button asChild variant="link" className="h-11 text-sm text-[#008069]">
              <Link href="/entrar">Entrar com e-mail</Link>
            </Button>
          </>
        )}
      </div>
    )
  }

  const { kind, phone, needsAdult, hasAccount, askCode, destination, haveAccountHref } = props

  async function enter() {
    if (needsAdult && !adult) {
      setError("A conta é só para maiores de idade. Para criar uma, é preciso ter 18 anos ou mais.")
      return
    }
    setError(null)
    setLoading(true)
    const result = await authClient.$fetch<{ returnTo: string | null; isNew: boolean }>("/whatsapp/enter", {
      method: "POST",
      body: { adult },
    })
    if (result.error) {
      setLoading(false)
      const failure = result.error as { code?: string; status?: number; message?: string }
      setError(["LINK_EXPIRED", "ADULT_REQUIRED", "ACCOUNT_EXISTS"].includes(failure.code ?? "") ? (failure.message ?? null) : authErrorMessage(failure))
      return
    }
    track("cadastro_metodo", { metodo: "link", lugar: "pagina_do_link" })
    // /whatsapp/enter é um endpoint nosso: o Better Auth não relê a sessão sozinho depois dele, e o site seguia como
    // se a pessoa não tivesse conta (o pedido de conta voltava ao tocar em Receber). Avisa a sessão e carrega a página
    // inteira, para nenhum componente ficar com a sessão vazia guardada.
    authClient.$store.notify("$sessionSignal")
    window.location.replace(result.data.returnTo ?? destination)
  }

  async function switchAccount() {
    setLoading(true)
    await authClient.signOut().catch(() => undefined)
    navigator.serviceWorker?.controller?.postMessage({ type: "sair" })
    router.refresh()
    setLoading(false)
  }

  if (kind === "other") {
    return (
      <div className="grid gap-5" data-testid="whatsapp-link-other">
        <NumberTakenArt className="mx-auto w-56" />
        <div className="grid gap-2 text-center">
          <h1 className="text-2xl font-bold tracking-tight">Esse número é de outra conta</h1>
          <p className="text-sm leading-relaxed text-[#111B21]/70">Para usar essa conta, saia da atual.</p>
        </div>
        <PhoneCard phone={phone} />
        <Button type="button" className="h-12 w-full text-base" disabled={loading} onClick={() => void switchAccount()}>
          {loading ? <Spinner /> : <WhatsappIcon className="size-5" />}
          Sair e entrar nessa conta
        </Button>
        <Button asChild variant="outline" className="h-12 w-full text-base">
          <Link href="/criar">Continuar na conta atual</Link>
        </Button>
      </div>
    )
  }

  if (askCode) {
    return (
      <div className="grid gap-5" data-testid="whatsapp-link-account">
        <NumberTakenArt className="mx-auto w-56" />
        <div className="grid gap-2 text-center">
          <h1 className="text-2xl font-bold tracking-tight">Esse número já tem conta</h1>
          <p className="text-sm leading-relaxed text-[#111B21]/70">Entre nela para receber sua figurinha no WhatsApp.</p>
        </div>
        <PhoneCard phone={phone} />
        <p className="text-center text-xs text-[#111B21]/60">Nenhuma conta nova foi criada.</p>
        <WhatsappEntryButton
          destination={destination}
          place="numero_com_conta"
          divider={false}
          label="Entrar nessa conta"
          phone={phone.replace(/\D/g, "")}
        />
        <Button asChild variant="outline" className="h-12 w-full text-base">
          <Link href={`/cadastro/whatsapp?volta=${encodeURIComponent(destination)}&lugar=numero_com_conta`}>Usar outro número</Link>
        </Button>
        <Button asChild variant="link" className="h-11 text-sm text-[#008069]">
          <Link href={`/entrar?volta=${encodeURIComponent(destination)}`}>Entrar com e-mail</Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="grid gap-4 text-center" data-testid="whatsapp-link-ready">
      <h1 className="text-2xl font-bold">{hasAccount ? "Entrar na sua conta" : "Criar sua conta"}</h1>
      <p className="text-sm text-[#111B21]/70">
        Com o WhatsApp <strong className="tabular-nums">{phone}</strong>. Sem senha.
      </p>
      {needsAdult ? (
        <label className="flex min-h-11 cursor-pointer items-center justify-center gap-3 text-sm">
          <input type="checkbox" checked={adult} onChange={(event) => setAdult(event.target.checked)} className="size-5 accent-[#008069]" />
          Tenho 18 anos ou mais
        </label>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-[#B42318]">
          {error}
        </p>
      ) : null}
      <Button type="button" className="h-12 w-full text-base" disabled={loading} aria-busy={loading} onClick={() => void enter()}>
        {loading ? <Spinner /> : null}
        Entrar
      </Button>
      <p className="text-xs leading-relaxed text-[#111B21]/60">
        Se não foi você que pediu, feche esta página. Ao entrar, você aceita os{" "}
        <Link href="/termos" className="font-semibold underline underline-offset-2">
          Termos
        </Link>{" "}
        e a{" "}
        <Link href="/privacidade" className="font-semibold underline underline-offset-2">
          Privacidade
        </Link>
        .
      </p>
      {haveAccountHref ? (
        <Link href={haveAccountHref} className="text-sm font-semibold text-[#008069] underline-offset-4 hover:underline">
          Já tenho conta com e-mail
        </Link>
      ) : null}
    </div>
  )
}

/** O número que a pessoa acabou de confirmar, já ligado a uma conta. */
function PhoneCard({ phone }: { phone: string }) {
  return (
    <div className="flex items-center gap-3 rounded-[1.75rem] bg-white p-4 ring-1 ring-[#111B21]/8">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#E6FFDA] text-[#103928]">
        <WhatsappIcon className="size-5" />
      </span>
      <div className="grid text-left">
        <strong className="text-lg tabular-nums">{phone}</strong>
        <span className="text-sm text-[#111B21]/60">Já está ligado a uma conta</span>
      </div>
    </div>
  )
}
