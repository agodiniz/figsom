"use client"

import { cheapestOfferLabel } from "@/lib/credit-packages"

import Link from "next/link"
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react"
import { toast } from "sonner"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { Spinner } from "@/components/icons/spinner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ResponsiveSheet } from "@/components/ui/responsive-sheet"
import { useBotDown, useBotNumber } from "@/hooks/use-bot-down"
import { rememberSignupPlace, track } from "@/lib/analytics"
import { authClient } from "@/lib/auth-client"
import { displayPhone } from "@/lib/phone-code"
import { readQuotaConfig } from "@/lib/quota-config"
import { formatPhone, normalizePhone } from "@/lib/signup-rules"
import { soundStickerChatHref } from "@/lib/whatsapp-bot"
import type { LoginRequestState } from "@/lib/whatsapp-entry"

/** Consulta a cada 3 s, por até 2 minutos. Depois disso, a pessoa pede para conferir. */
const POLL_MS = 3000
const POLL_FOR_MS = 2 * 60_000
/** Se a página continuar na frente depois disso, o WhatsApp provavelmente não abriu (o navegador não diz). */
const NOT_OPENED_AFTER_MS = 3000

const PHONE_ERROR = "Confere o número: DDD + 9 dígitos."
const ADULT_ERROR = "A conta é só para maiores de idade. Para criar uma, é preciso ter 18 anos ou mais."
const OFFLINE = "Sem conexão. Confere a internet e tenta de novo."

type Pending = { phone: string; code: string; text: string; href: string; expiresAt: number; openedAt: number | null }

/** O pedido em andamento sobrevive a fechar e reabrir a folha. */
let remembered: Pending | null = null

export type WhatsappEntryProps = {
  /** Para onde ir se o link abrir em outro navegador. */
  returnTo?: string
  /** Figurinha recém-criada sem conta e o segredo que prova que foi esta pessoa que publicou. */
  stickerId?: string | null
  claim?: string | null
  /** Onde a folha abriu, para a medição. */
  place: string
  /** Fecha a folha. Sem isso, não há "Agora não". */
  onClose?: () => void
  /** Entrou pela página de login: segue para o destino. Sem isso, mostra "Conta ativada!". */
  onSignedIn?: () => void
  haveAccountHref?: string
}

export function WhatsappEntry(props: WhatsappEntryProps) {
  const { data: session, refetch } = authClient.useSession()
  const [pending, setPending] = useState<Pending | null>(() =>
    remembered && remembered.expiresAt > Date.now() ? remembered : null,
  )
  const [started] = useState(() => Boolean(session))

  const keep = useCallback((next: Pending | null) => {
    remembered = next
    setPending(next)
  }, [])

  const signedIn = Boolean(session) && !started
  const { onSignedIn } = props
  useEffect(() => {
    if (!signedIn) return
    remembered = null
    onSignedIn?.()
  }, [signedIn, onSignedIn])

  if (signedIn) return onSignedIn ? <Loading /> : <Activated {...props} />
  if (pending) return <Waiting {...props} pending={pending} onChange={keep} refetch={refetch} />
  return <PhoneStep {...props} onCreated={keep} />
}

/** A folha "Entrar com WhatsApp", por cima de onde a pessoa estava, para não perder a figurinha. */
export function WhatsappEntrySheet({
  open,
  onOpenChange,
  title = "Entrar com WhatsApp",
  description = "Grátis, sem e-mail e sem senha.",
  ...props
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title?: string
  description?: string
} & Omit<WhatsappEntryProps, "onClose">) {
  const { data: session } = authClient.useSession()
  useEffect(() => {
    if (!open) return
    track("cadastro_folha_aberta", { lugar: props.place })
    if (props.place) rememberSignupPlace(props.place)
  }, [open, props.place])
  // Fechou sem entrar: onde o pedido de conta perde gente. Depois de entrar, fechar a folha é só sair dela.
  function change(next: boolean) {
    if (!next && open && !session) track("cadastro_folha_fechada", { lugar: props.place })
    onOpenChange(next)
  }
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={change}
      title={title}
      description={description}
      aboveWatch
    >
      <div data-testid="whatsapp-entry-sheet">{open ? <WhatsappEntry {...props} onClose={() => onOpenChange(false)} /> : null}</div>
    </ResponsiveSheet>
  )
}

function Loading() {
  return (
    <div className="grid h-32 place-items-center" role="status" aria-label="Entrando">
      <Spinner />
    </div>
  )
}

function PhoneStep({
  returnTo,
  stickerId,
  claim,
  place,
  onClose,
  haveAccountHref,
  onCreated,
}: WhatsappEntryProps & { onCreated: (pending: Pending) => void }) {
  const botDown = useBotDown()
  const [phone, setPhone] = useState("")
  const [adult, setAdult] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<{ field: "phone" | "adult" | "form"; message: string } | null>(null)
  const id = useId()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalized = normalizePhone(phone)
    if (!normalized) return setError({ field: "phone", message: PHONE_ERROR })
    if (!adult) return setError({ field: "adult", message: ADULT_ERROR })
    setError(null)
    setLoading(true)
    track("cadastro_metodo", { metodo: "whatsapp", lugar: place })
    try {
      const response = await fetch("/api/entrar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: normalized, adult, returnTo, stickerId, claim, lugar: place }),
      })
      const body = (await response.json().catch(() => ({}))) as {
        code?: string
        text?: string
        href?: string
        expiresAt?: string
        error?: string
      }
      if (!response.ok || !body.code || !body.text || !body.href || !body.expiresAt) {
        setError({ field: "form", message: body.error ?? "Não deu certo agora. Tenta de novo." })
        return
      }
      onCreated({
        phone: normalized,
        code: body.code,
        text: body.text,
        href: body.href,
        expiresAt: Date.parse(body.expiresAt),
        openedAt: null,
      })
    } catch {
      setError({ field: "form", message: OFFLINE })
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      {botDown ? <BotDown /> : null}
      <div className="grid gap-2">
        <Label htmlFor={`${id}-phone`}>Seu WhatsApp, com DDD</Label>
        <Input
          id={`${id}-phone`}
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          enterKeyHint="go"
          value={phone}
          onChange={(event) => {
            setPhone(formatPhone(event.target.value))
            if (error?.field === "phone") setError(null)
          }}
          aria-invalid={error?.field === "phone" || undefined}
          aria-describedby={error?.field === "phone" ? `${id}-error` : undefined}
          className="h-12 rounded-2xl bg-white px-4 text-base aria-invalid:border-[#E5484D]"
          placeholder="(11) 91234-5678"
        />
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={adult}
          onChange={(event) => {
            setAdult(event.target.checked)
            if (error?.field === "adult") setError(null)
          }}
          className="size-5 accent-[#008069]"
        />
        Tenho 18 anos ou mais
      </label>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-[#B42318]">
          {error.message}
        </p>
      ) : null}
      <Button type="submit" className="h-14 w-full text-base" disabled={loading || botDown} aria-busy={loading}>
        {loading ? <Spinner /> : <WhatsappIcon className="size-6" />}
        Continuar com WhatsApp
      </Button>
      <p className="text-center text-xs leading-relaxed text-[#111B21]/60">
        Ao continuar, você aceita os{" "}
        <Link href="/termos" className="font-semibold underline underline-offset-2">
          Termos
        </Link>{" "}
        e a{" "}
        <Link href="/privacidade" className="font-semibold underline underline-offset-2">
          Privacidade
        </Link>
        .
      </p>
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1">
        {haveAccountHref ? (
          <Link
            href={haveAccountHref}
            onClick={() => track("cadastro_metodo", { metodo: "email", lugar: place })}
            className="inline-flex h-11 items-center text-sm font-semibold text-[#008069] underline-offset-4 hover:underline"
          >
            Já tenho conta
          </Link>
        ) : null}
        {onClose ? (
          <button type="button" onClick={onClose} className="h-11 text-sm font-semibold text-[#111B21]/60 underline-offset-4 hover:underline">
            Agora não
          </button>
        ) : null}
      </div>
    </form>
  )
}

function BotDown() {
  return (
    <p role="status" className="rounded-2xl bg-[#FFF3D6] px-3 py-2 text-sm leading-relaxed text-[#5c3d00]">
      Nosso número do WhatsApp está fora do ar. Assim que ele voltar, o botão libera sozinho.
    </p>
  )
}

function Waiting({
  pending,
  onChange,
  refetch,
  place,
}: WhatsappEntryProps & { pending: Pending; onChange: (pending: Pending | null) => void; refetch: () => unknown }) {
  const botDown = useBotDown()
  const [state, setState] = useState<LoginRequestState>("aguardando")
  const [showHelp, setShowHelp] = useState(false)
  const [round, setRound] = useState(0)
  const [stopped, setStopped] = useState(false)
  const expired = state === "expirado" || state === "usado"
  const opened = pending.openedAt !== null
  // O site só vê o código vencido ou já usado; o código errado mandado ao bot sai do bot (whatsapp_codigo_erro, canal bot).
  useEffect(() => {
    if (expired) track("whatsapp_codigo_erro", { motivo: state, canal: "site", lugar: place })
  }, [expired, state, place])
  // A identidade de refetch pode mudar a cada render, e isso não pode reiniciar a contagem dos 2 minutos.
  const reload = useRef(refetch)
  useEffect(() => {
    reload.current = refetch
  })

  const check = useCallback(async () => {
    // A sessão só aparece aqui se o link abriu neste mesmo navegador.
    void reload.current()
    const response = await fetch("/api/entrar/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: pending.code }),
    }).catch(() => null)
    if (!response?.ok) return
    const body = (await response.json().catch(() => null)) as { state?: LoginRequestState } | null
    if (body?.state) setState(body.state)
  }, [pending.code])

  useEffect(() => {
    if (!opened) return
    const startedAt = Date.now()
    const timer = window.setInterval(() => {
      if (Date.now() - startedAt > POLL_FOR_MS) {
        window.clearInterval(timer)
        setStopped(true)
        return
      }
      if (document.visibilityState === "visible") void check()
    }, POLL_MS)
    // Voltar do WhatsApp é quando a resposta costuma já ter chegado.
    const onVisible = () => {
      if (document.visibilityState === "visible") void check()
    }
    document.addEventListener("visibilitychange", onVisible)
    window.addEventListener("focus", onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", onVisible)
      window.removeEventListener("focus", onVisible)
    }
  }, [opened, round, check])

  function open() {
    onChange({ ...pending, openedAt: Date.now() })
    setStopped(false)
    setRound((value) => value + 1)
    window.setTimeout(() => {
      if (document.visibilityState === "visible") setShowHelp(true)
    }, NOT_OPENED_AFTER_MS)
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(pending.text)
      toast.success("Mensagem copiada. Cole na conversa com o bot e envie.")
    } catch {
      toast.error("Não deu para copiar. Selecione o texto e copie.")
    }
  }

  const phone = displayPhone(pending.phone)
  const change = (
    <button
      type="button"
      onClick={() => {
        if (expired) track("whatsapp_codigo_reenviado", { lugar: place })
        onChange(null)
      }}
      className="h-11 justify-self-center text-sm font-semibold text-[#008069] underline-offset-4 hover:underline"
    >
      {expired ? "Gerar novo código" : `${phone} não é seu número? Trocar`}
    </button>
  )

  if (expired) {
    return (
      <div className="grid gap-3 text-center">
        <p role="status" className="text-sm">
          Esse código venceu ou já foi usado.
        </p>
        {change}
      </div>
    )
  }

  const web = `https://web.whatsapp.com/send?${new URL(pending.href).searchParams.toString()}&phone=${new URL(pending.href).pathname.slice(1)}`

  return (
    <div className="grid gap-4" data-testid="whatsapp-entry-waiting">
      <div className="grid gap-1 text-center">
        <h3 className="text-lg font-bold">Falta só ativar seu número</h3>
        <p className="text-sm leading-relaxed text-[#111B21]/70">
          Envie a mensagem pronta pelo <strong className="tabular-nums">{phone}</strong> e toque no link que vamos
          responder.
        </p>
      </div>
      {botDown ? <BotDown /> : null}
      {state === "numero_diferente" ? (
        <p role="alert" className="rounded-2xl bg-[#FDECEC] px-3 py-2 text-sm leading-relaxed text-[#7a1717]">
          A mensagem chegou de outro número. Corrija o celular ou envie pelo {phone}.
        </p>
      ) : null}
      {state === "enviado" ? (
        <p role="status" className="rounded-2xl bg-[#E6FFDA] px-3 py-2 text-sm font-semibold text-[#103928]">
          Respondemos no WhatsApp. Toque no link da conversa para entrar.
        </p>
      ) : null}
      <a
        href={pending.href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={open}
        data-testid="whatsapp-entry-open"
        className="inline-flex h-14 touch-manipulation items-center justify-center gap-2.5 rounded-full bg-[#25D366] px-5 text-base font-bold text-[#103928] outline-none hover:bg-[#1ebe5d] focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
      >
        <WhatsappIcon className="size-6" />
        {opened ? "Abrir o WhatsApp de novo" : "Abrir o WhatsApp e enviar"}
      </a>
      {opened && !stopped && state !== "enviado" ? (
        <p role="status" className="flex items-center justify-center gap-2 text-sm font-semibold text-[#103928]">
          <Spinner /> Esperando sua mensagem…
        </p>
      ) : null}
      {stopped ? (
        <Button
          type="button"
          variant="outline"
          className="h-12"
          onClick={() => {
            setStopped(false)
            setRound((value) => value + 1)
            void check()
          }}
        >
          Já enviei, conferir de novo
        </Button>
      ) : null}
      {showHelp || stopped ? (
        <div data-testid="whatsapp-entry-help" className="grid gap-2 rounded-2xl bg-white p-4 text-sm ring-1 ring-[#111B21]/8">
          <p className="font-bold">O WhatsApp não abriu?</p>
          <p className="text-[#111B21]/75">Envie esta mensagem para o nosso número, pelo {phone}:</p>
          <p className="rounded-xl bg-[#D9FDD3] px-3 py-2 break-words select-all">{pending.text}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" className="h-11 px-4" onClick={() => void copy()}>
              Copiar mensagem
            </Button>
            <a
              href={web}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => track("cadastro_metodo", { metodo: "whatsapp_web", lugar: place })}
              className="inline-flex h-11 items-center px-2 font-semibold text-[#008069] underline-offset-4 hover:underline"
            >
              Abrir o WhatsApp Web
            </a>
          </div>
        </div>
      ) : null}
      {change}
    </div>
  )
}

/** Primeiro acesso, no mesmo navegador em que a pessoa criou a figurinha: ela volta para onde estava. */
function Activated({ stickerId, onClose }: WhatsappEntryProps) {
  const botNumber = useBotNumber()
  const { accountPerDay } = readQuotaConfig()
  const botHref = stickerId ? soundStickerChatHref(stickerId, botNumber) : null
  return (
    <div role="status" data-testid="whatsapp-entry-done" className="grid justify-items-center gap-3 py-2 text-center">
      <p className="text-lg font-bold">Conta ativada!</p>
      <p className="text-sm text-[#111B21]/75">Você tem até {accountPerDay} envios grátis por dia, com marca d&apos;água.</p>
      {botHref ? (
        <a
          href={botHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            track("bot_pedido_aberto", { lugar: "conta_ativada" })
            window.setTimeout(() => onClose?.(), 0)
          }}
          className="inline-flex h-14 w-full items-center justify-center gap-2.5 rounded-full bg-[#25D366] px-5 text-base font-bold text-[#103928]"
        >
          <WhatsappIcon className="size-6" />
          Receber no WhatsApp
        </a>
      ) : onClose ? (
        <Button type="button" className="h-12 w-full text-base" onClick={onClose}>
          Continuar
        </Button>
      ) : null}
      <Link
        href="/creditos?origem=conta_ativada"
        className="text-sm font-semibold text-[#008069] underline-offset-4 hover:underline"
      >
        Quer mandar sem marca d&apos;água? {cheapestOfferLabel()}
      </Link>
    </div>
  )
}
