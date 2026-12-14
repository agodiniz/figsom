"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { WhatsappEntryButton } from "@/components/auth/whatsapp-entry-button"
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
      <div className="grid gap-4 text-center" data-testid="whatsapp-link-expired">
        <h1 className="text-2xl font-bold">Esse link venceu</h1>
        <p className="text-sm text-[#111B21]/70">Ele vale 30 minutos e funciona uma vez só.</p>
        {props.signedIn ? (
          <Button asChild className="h-12 text-base">
            <Link href="/criar">Criar figurinha</Link>
          </Button>
        ) : (
          <>
            <WhatsappEntryButton destination="/criar" />
            <Link href="/entrar" className="text-sm font-semibold text-[#008069] underline-offset-4 hover:underline">
              Entrar com e-mail
            </Link>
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
    router.replace(result.data.returnTo ?? destination)
    router.refresh()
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
      <div className="grid gap-4 text-center" data-testid="whatsapp-link-other">
        <h1 className="text-2xl font-bold">Esse número é de outra conta</h1>
        <p className="text-sm leading-relaxed text-[#111B21]/70">
          <strong className="tabular-nums">{phone}</strong> já está ligado a outra conta. Para usar essa, saia da atual.
        </p>
        <Button type="button" className="h-12 text-base" disabled={loading} onClick={() => void switchAccount()}>
          {loading ? <Spinner /> : null}
          Sair e usar a conta deste número
        </Button>
        <Link href="/criar" className="text-sm font-semibold text-[#008069] underline-offset-4 hover:underline">
          Continuar na conta atual
        </Link>
      </div>
    )
  }

  if (askCode) {
    return (
      <div className="grid gap-4 text-center" data-testid="whatsapp-link-account">
        <h1 className="text-2xl font-bold">Você já tem conta</h1>
        <p className="text-sm text-[#111B21]/70">
          O WhatsApp <strong className="tabular-nums">{phone}</strong> já está ligado a uma conta.
        </p>
        <WhatsappEntryButton destination={destination} />
        <Link href={`/entrar?volta=${encodeURIComponent(destination)}`} className="text-sm font-semibold text-[#008069] underline-offset-4 hover:underline">
          Entrar com e-mail
        </Link>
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
      <Button type="button" className="h-14 text-base" disabled={loading} aria-busy={loading} onClick={() => void enter()}>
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
