"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react"
import { toast } from "sonner"
import { ChatPreview, ExpiredLinkArt } from "@/components/auth/whatsapp-illustrations"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { ChevronLeftIcon } from "@/components/icons/chevron-left"
import { Spinner } from "@/components/icons/spinner"
import { Button } from "@/components/ui/button"
import { useBotDown, useBotNumber } from "@/hooks/use-bot-down"
import { posthogBrowserId, rememberSignupPlace, track } from "@/lib/analytics"
import { authClient } from "@/lib/auth-client"
import { recheckBotStatus } from "@/lib/bot-status"
import { cheapestOfferLabel } from "@/lib/credit-packages"
import { displayPhone } from "@/lib/phone-code"
import { readQuotaConfig } from "@/lib/quota-config"
import { formatPhone, normalizePhone, PHONE_MESSAGES, phoneProblem } from "@/lib/signup-rules"
import { withoutResumeSend } from "@/lib/resume-send"
import { soundStickerChatHref } from "@/lib/whatsapp-bot"
import { LOGIN_CODE_PREFIX, type LoginRequestState } from "@/lib/whatsapp-entry"
import {
  ACTIVATE_PATH,
  appHref,
  clearSignup,
  isTouchDevice,
  pendingSignupSnapshot,
  readSignupContext,
  savePendingSignup,
  saveSignupContext,
  signupHref,
  subscribePendingSignup,
  webHref,
  type PendingSignup,
  type SignupContext,
} from "@/lib/whatsapp-signup"

/** Consulta a cada 3 s, por até 2 minutos. Depois disso, a pessoa pede para conferir. */
const POLL_MS = 3000
const POLL_FOR_MS = 2 * 60_000
/** Se a página continuar na frente depois disso, o WhatsApp provavelmente não abriu (o navegador não diz). */
const NOT_OPENED_AFTER_MS = 3000

// Quem esquece a caixa não é menor de idade: a mensagem diz o que marcar, sem soar como recusa.
const ADULT_ERROR = "Marque “Tenho 18 anos ou mais” para continuar."
const OFFLINE = "Sem conexão. Confere a internet e tenta de novo."

const LINK = "text-sm font-semibold text-[#008069] underline-offset-4 hover:underline"

/** Pede o código ao servidor. Devolve o pedido ou a mensagem de erro. */
async function requestCode(phone: string, context: SignupContext): Promise<PendingSignup | string> {
  try {
    const response = await fetch("/api/entrar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phone,
        adult: true,
        returnTo: context.returnTo,
        stickerId: context.stickerId,
        claim: context.claim,
        lugar: context.place,
        // Liga o cadastro à visita mesmo sem o cookie do PostHog (quem não aceitou a medição).
        ph: posthogBrowserId(),
      }),
    })
    const body = (await response.json().catch(() => ({}))) as {
      code?: string
      text?: string
      href?: string
      expiresAt?: string
      error?: string
    }
    if (!response.ok || !body.code || !body.text || !body.href || !body.expiresAt) {
      return body.error ?? "Não deu certo agora. Tenta de novo."
    }
    return { phone, code: body.code, text: body.text, href: body.href, expiresAt: Date.parse(body.expiresAt), openedAt: null }
  } catch {
    return OFFLINE
  }
}

/**
 * Abre a conversa com o bot já com a mensagem. No celular, pelo app (whatsapp://), sem trocar esta página; no
 * computador, o wa.me numa aba nova. Precisa vir de um toque, ou o navegador barra.
 */
function openWhatsapp(pending: PendingSignup, place: string, how: "automatico" | "botao" | "reenvio" | "novo_codigo") {
  const touch = isTouchDevice()
  track("whatsapp_aberto", { lugar: place, como: how, aparelho: touch ? "celular" : "computador" })
  if (touch) window.location.href = appHref(pending.href)
  else window.open(pending.href, "_blank", "noopener,noreferrer")
}

/** Manda o evento uma vez por montagem, quando `when` fica verdadeiro. */
function useTrackOnce(event: Parameters<typeof track>[0], when: boolean, properties: Record<string, string | number | boolean | null>) {
  const sent = useRef(false)
  const props = useRef(properties)
  useEffect(() => {
    props.current = properties
  })
  useEffect(() => {
    if (!when || sent.current) return
    sent.current = true
    track(event, props.current)
  }, [event, when])
}

/** O contexto guardado vale para este destino; sem ele, só o destino e o lugar da URL. */
function contextFor(returnTo: string, place: string): SignupContext {
  const saved = readSignupContext()
  if (saved && saved.returnTo === returnTo) return saved
  return { returnTo, stickerId: null, claim: null, place }
}

const noop = () => () => {}

/** false no HTML do servidor, true no navegador: o sessionStorage só existe aqui. */
function useMounted() {
  return useSyncExternalStore(noop, () => true, () => false)
}

/** Coluna da tela: conteúdo em cima, ação principal embaixo. */
function Screen({ children, footer, testId }: { children: ReactNode; footer: ReactNode; testId: string }) {
  return (
    <div data-testid={testId} className="mx-auto flex min-h-[calc(100dvh-11rem)] w-full max-w-md flex-col pt-3 pb-8">
      <div className="grid gap-5">{children}</div>
      <div className="mt-auto grid gap-3 pt-8">{footer}</div>
    </div>
  )
}

function Heading({ title, lead, badge }: { title: string; lead: ReactNode; badge?: string }) {
  return (
    <div className="grid gap-2">
      {badge ? (
        <span className="justify-self-start rounded-full bg-[#E6FFDA] px-2.5 py-1 text-xs font-bold text-[#103928]">{badge}</span>
      ) : null}
      <h1 className="text-2xl font-bold tracking-tight text-balance">{title}</h1>
      <p className="text-sm leading-relaxed text-[#111B21]/70">{lead}</p>
    </div>
  )
}

function BotDownNotice() {
  return (
    <p role="status" className="flex gap-2 rounded-2xl bg-[#FFF3D6] px-3 py-2.5 text-sm leading-relaxed text-[#5c3d00]">
      <span aria-hidden="true">⚠️</span>
      Nosso número do WhatsApp está fora do ar. Tente de novo em alguns minutos.
    </p>
  )
}

function BackButton({ fallback }: { fallback: string }) {
  const router = useRouter()
  return (
    <button
      type="button"
      onClick={() => (window.history.length > 1 ? router.back() : router.replace(fallback))}
      className="-ml-2 inline-flex h-11 items-center gap-1 justify-self-start rounded-full px-2 text-sm font-semibold text-[#008069] hover:bg-[#008069]/8"
    >
      <AnimatedIcon icon={ChevronLeftIcon} size={16} />
      Voltar
    </button>
  )
}

/** S03 · "Qual é o seu WhatsApp?": o número e os 18 anos. Continuar já abre o WhatsApp e leva à tela de ativar. */
export function WhatsappPhoneScreen({ returnTo, place, initialPhone }: { returnTo: string; place: string; initialPhone?: string }) {
  const router = useRouter()
  const { data: session, isPending } = authClient.useSession()
  const botDown = useBotDown()
  const [phone, setPhone] = useState(() => (initialPhone ? formatPhone(initialPhone) : ""))
  const [adult, setAdult] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<{ field: "phone" | "adult" | "form"; message: string } | null>(null)
  const id = useId()
  const valid = normalizePhone(phone) !== null
  const ready = valid && adult && !botDown

  useEffect(() => {
    rememberSignupPlace(place)
  }, [place])
  useTrackOnce("cadastro_tela_numero_vista", true, { lugar: place })
  useTrackOnce("bot_fora_do_ar_mostrado", botDown, { lugar: place, tela: "numero" })

  // Quem já entrou não cadastra de novo.
  useEffect(() => {
    if (!isPending && session) router.replace(returnTo)
  }, [isPending, session, router, returnTo])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading || botDown) return
    const normalized = normalizePhone(phone)
    if (!normalized) {
      const problem = phoneProblem(phone) ?? "invalido"
      track("cadastro_numero_invalido", { lugar: place, momento: "continuar", motivo: problem })
      return setError({ field: "phone", message: PHONE_MESSAGES[problem] })
    }
    if (!adult) {
      track("cadastro_idade_barrada", { lugar: place, metodo: "whatsapp" })
      return setError({ field: "adult", message: ADULT_ERROR })
    }
    setError(null)
    setLoading(true)
    track("cadastro_metodo", { metodo: "whatsapp", lugar: place })
    const context = contextFor(returnTo, place)
    const result = await requestCode(normalized, context)
    if (typeof result === "string") {
      setLoading(false)
      setError({ field: "form", message: result })
      return
    }
    // Ainda dentro do toque: o navegador deixa abrir o WhatsApp. A tela de ativar fica esperando a volta.
    const pending = { ...result, openedAt: Date.now() }
    saveSignupContext(context)
    savePendingSignup(pending)
    openWhatsapp(pending, place, "automatico")
    router.push(`${ACTIVATE_PATH}?volta=${encodeURIComponent(returnTo)}`)
  }

  const phoneError = error?.field === "phone"
  const adultError = error?.field === "adult"

  return (
    <form onSubmit={submit} noValidate>
      <Screen
        testId="whatsapp-signup-phone"
        footer={
          <>
            <p className="text-center text-xs leading-relaxed text-[#111B21]/60">
              Vamos abrir o WhatsApp com uma mensagem pronta. É só tocar em enviar. Ao continuar, você aceita os{" "}
              <Link href="/termos" className="font-semibold underline underline-offset-2">
                Termos
              </Link>{" "}
              e a{" "}
              <Link href="/privacidade" className="font-semibold underline underline-offset-2">
                Privacidade
              </Link>
              .
            </p>
            {error?.field === "form" ? (
              <p role="alert" className="text-center text-sm text-[#B42318]">
                {error.message}
              </p>
            ) : null}
            <Button
              type="submit"
              data-testid="whatsapp-signup-continue"
              aria-disabled={!ready || undefined}
              aria-busy={loading}
              disabled={loading || botDown}
              className="h-12 w-full text-base aria-disabled:bg-[#111B21]/8 aria-disabled:text-[#111B21]/45 aria-disabled:hover:bg-[#111B21]/8"
            >
              {loading ? <Spinner /> : <WhatsappIcon className="size-5" />}
              {loading ? "Abrindo o WhatsApp…" : "Continuar no WhatsApp"}
            </Button>
          </>
        }
      >
        <BackButton fallback={returnTo} />
        <Heading
          title="Qual é o seu WhatsApp?"
          lead="É por ele que você recebe as figurinhas. Vamos confirmar o número ali mesmo, sem código por SMS."
        />
        {botDown ? <BotDownNotice /> : null}
        <div className="grid gap-2">
          <label htmlFor={`${id}-phone`} className="sr-only">
            Seu WhatsApp, com DDD
          </label>
          <div
            className={`flex h-14 items-center gap-3 rounded-2xl border-2 bg-white px-4 transition-colors focus-within:border-[#25D366] ${
              phoneError ? "border-[#E5484D]" : "border-[#111B21]/12"
            } ${loading ? "opacity-60" : ""}`}
          >
            <span className="shrink-0 border-r border-[#111B21]/12 pr-3 text-sm font-semibold" aria-hidden="true">
              BR +55
            </span>
            <input
              id={`${id}-phone`}
              name="phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              enterKeyHint="go"
              disabled={loading}
              value={phone}
              onChange={(event) => {
                setPhone(formatPhone(event.target.value))
                if (phoneError) setError(null)
              }}
              onBlur={() => {
                const problem = phone ? phoneProblem(phone) : null
                if (!problem || phoneError) return
                track("cadastro_numero_invalido", { lugar: place, momento: "campo", motivo: problem })
                setError({ field: "phone", message: PHONE_MESSAGES[problem] })
              }}
              aria-invalid={phoneError || undefined}
              aria-describedby={phoneError ? `${id}-error` : undefined}
              className="h-full min-w-0 flex-1 bg-transparent text-base font-semibold tabular-nums outline-none placeholder:font-normal placeholder:text-[#111B21]/40"
              placeholder="(11) 91234-5678"
            />
          </div>
          {phoneError ? (
            <p id={`${id}-error`} role="alert" className="text-sm text-[#B42318]">
              {error.message}
            </p>
          ) : null}
        </div>
        <div className="grid gap-1.5">
          <label className={`flex min-h-11 cursor-pointer items-center gap-3 text-sm ${loading ? "opacity-60" : ""}`}>
            <input
              type="checkbox"
              checked={adult}
              disabled={loading}
              onChange={(event) => {
                setAdult(event.target.checked)
                if (adultError) setError(null)
              }}
              aria-invalid={adultError || undefined}
              className={`size-5 rounded accent-[#103928] ${adultError ? "outline-2 outline-offset-1 outline-[#E5484D]" : ""}`}
            />
            Tenho 18 anos ou mais
          </label>
          {adultError ? (
            <p role="alert" className="text-sm leading-relaxed text-[#B42318]">
              {error.message}
            </p>
          ) : null}
        </div>
      </Screen>
    </form>
  )
}

type View = "intro" | "opening" | "help" | "waiting"

/**
 * S04 · "Falta só ativar seu número". A pessoa chega aqui com o WhatsApp já aberto; quando volta sem ter confirmado,
 * fica esperando a confirmação (S05e). Também cobre o WhatsApp que não abriu (E1), o bot fora do ar (E2) e o código
 * vencido (E3).
 */
export function WhatsappActivateScreen({ returnTo }: { returnTo: string }) {
  const router = useRouter()
  const mounted = useMounted()
  const { data: session, isPending, refetch } = authClient.useSession()
  const pending = useSyncExternalStore(subscribePendingSignup, pendingSignupSnapshot, () => null)
  // O contexto é lido uma vez: depois de entrar, o clearSignup apaga o guardado e a tela ainda precisa da figurinha.
  const [context] = useState<SignupContext | null>(() => (typeof window === "undefined" ? null : contextFor(returnTo, "ativar")))
  const [done, setDone] = useState(false)
  // Só se chega aqui com um pedido em andamento (a tela do número e o /api/entrar barram quem já tem sessão): a
  // sessão que aparece é a da conta que acabou de ser ativada.
  // Guarda que entrou: o clearSignup abaixo apaga o pedido, e a tela não pode voltar para o "carregando".
  if (session && pending && !done) setDone(true)
  const signedIn = Boolean(session) && (done || pending !== null)
  const stickerId = context?.stickerId ?? null

  useEffect(() => {
    if (!mounted || isPending || pending || signedIn) return
    router.replace(session ? returnTo : signupHref({ returnTo, place: context?.place ?? "ativar" }))
  }, [mounted, isPending, pending, signedIn, session, router, returnTo, context])

  useEffect(() => {
    if (!done) return
    clearSignup()
    if (stickerId) return
    router.replace(returnTo)
    router.refresh()
  }, [done, stickerId, router, returnTo])

  const keep = useCallback((next: PendingSignup) => savePendingSignup(next), [])

  if (signedIn && stickerId) return <Activated stickerId={stickerId} returnTo={returnTo} />
  if (!pending || !context || signedIn) {
    return (
      <div className="grid h-64 place-items-center" role="status" aria-label="Carregando">
        <Spinner />
      </div>
    )
  }
  return <Activate pending={pending} context={context} onChange={keep} refetch={refetch} />
}

function Activate({
  pending,
  context,
  onChange,
  refetch,
}: {
  pending: PendingSignup
  context: SignupContext
  onChange: (pending: PendingSignup) => void
  refetch: () => unknown
}) {
  const botDown = useBotDown()
  const place = context.place
  const [state, setState] = useState<LoginRequestState>("aguardando")
  const [view, setView] = useState<View>(() => {
    if (pending.openedAt === null) return "intro"
    // Acabou de abrir na tela do número: espera a volta. Recarregou depois: já está esperando a confirmação.
    return Date.now() - pending.openedAt < NOT_OPENED_AFTER_MS ? "opening" : "waiting"
  })
  const [round, setRound] = useState(0)
  const [stopped, setStopped] = useState(false)
  const [renewing, setRenewing] = useState(false)
  // O link usado em outro navegador: esta aba pede a sessão da conta nova (lib/auth-whatsapp.ts, /whatsapp/handoff).
  const handoff = useRef<"idle" | "trying" | "done" | "failed">("idle")
  const expired = state === "expirado" || state === "usado"
  const opened = pending.openedAt !== null
  const phone = displayPhone(pending.phone)
  const code = `${LOGIN_CODE_PREFIX}${pending.code}`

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
    // Link aberto neste mesmo navegador: a sessão já está no cookie.
    void reload.current()
    const response = await fetch("/api/entrar/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: pending.code }),
    }).catch(() => null)
    if (!response?.ok) return
    const body = (await response.json().catch(() => null)) as { state?: LoginRequestState } | null
    if (!body?.state) return
    if (body.state === "usado" && handoff.current !== "failed") {
      // O link abriu em outro navegador (o do WhatsApp, ou o Safari quando veio do Instagram): a conta nova vem para cá.
      if (handoff.current !== "idle") return
      handoff.current = "trying"
      const result = await authClient
        .$fetch<{ ok: boolean }>("/whatsapp/handoff", { method: "POST", body: { code: pending.code } })
        .catch(() => null)
      if (result && !result.error) {
        handoff.current = "done"
        track("whatsapp_sessao_recebida", { lugar: place })
        // Endpoint nosso: o Better Auth não relê a sessão sozinho depois dele.
        authClient.$store.notify("$sessionSignal")
        await reload.current()
        return
      }
      handoff.current = "failed"
      track("whatsapp_sessao_nao_recebida", { lugar: place })
    }
    setState(body.state)
  }, [pending.code, place])

  // Depois de abrir: se a página some, a pessoa foi ao WhatsApp e, na volta, espera a confirmação. Se fica na frente
  // por 3 s, o WhatsApp não abriu (E1).
  useEffect(() => {
    if (view !== "opening") return
    let left = false
    const onHide = () => {
      if (document.visibilityState === "hidden") left = true
      else if (left) setView("waiting")
    }
    document.addEventListener("visibilitychange", onHide)
    const timer = window.setTimeout(() => {
      if (!left && document.visibilityState === "visible") setView("help")
    }, NOT_OPENED_AFTER_MS)
    return () => {
      document.removeEventListener("visibilitychange", onHide)
      window.clearTimeout(timer)
    }
  }, [view, round])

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

  useTrackOnce("cadastro_esperando_confirmacao", view === "waiting", { lugar: place })
  useTrackOnce("whatsapp_nao_abriu", view === "help", { lugar: place })
  useTrackOnce("bot_fora_do_ar_mostrado", botDown, { lugar: place, tela: "ativar" })

  function open(how: "botao" | "reenvio" | "novo_codigo", next: PendingSignup = pending) {
    const marked = { ...next, openedAt: Date.now() }
    onChange(marked)
    openWhatsapp(marked, place, how)
    setStopped(false)
    setView("opening")
    setRound((value) => value + 1)
  }

  async function copy() {
    track("whatsapp_codigo_copiado", { lugar: place, tela: view === "help" ? "nao_abriu" : "esperando" })
    try {
      await navigator.clipboard.writeText(code)
      toast.success("Código copiado. Cole na conversa com o bot e envie.")
    } catch {
      toast.error("Não deu para copiar. Selecione o código e copie.")
    }
  }

  // E3 no próprio fluxo: pede um código novo para o mesmo número e já abre o WhatsApp.
  async function renew() {
    track("whatsapp_codigo_reenviado", { lugar: place })
    setRenewing(true)
    const result = await requestCode(pending.phone, context)
    setRenewing(false)
    if (typeof result === "string") {
      toast.error(result)
      return
    }
    setState("aguardando")
    open("novo_codigo", result)
  }

  const changeNumber = (
    <Link
      href={signupHref({ returnTo: context.returnTo, place })}
      replace
      onClick={() => {
        track("cadastro_numero_trocado", { lugar: place, estado: state })
        savePendingSignup(null)
      }}
      className={`${LINK} justify-self-center`}
    >
      {phone} não é seu número? Trocar
    </Link>
  )

  if (state === "usado") {
    return (
      <Screen
        testId="whatsapp-signup-elsewhere"
        footer={
          <>
            <Button type="button" className="h-12 w-full text-base" disabled={renewing || botDown} onClick={() => void renew()}>
              {renewing ? <Spinner /> : <WhatsappIcon className="size-5" />}
              Entrar aqui também
            </Button>
            <Button asChild variant="link" className="h-11 text-sm">
              <Link href={context.returnTo}>{context.stickerId ? "Voltar para a figurinha" : "Voltar"}</Link>
            </Button>
          </>
        }
      >
        <div className="grid gap-2 pt-6 text-center">
          <h1 className="text-2xl font-bold tracking-tight">Seu número já está ativado</h1>
          <p className="text-sm leading-relaxed text-[#111B21]/70">
            O link do WhatsApp abriu em outro navegador, e sua conta ficou aberta lá. Para entrar aqui também, mande um
            código novo.
          </p>
        </div>
      </Screen>
    )
  }

  if (expired) {
    return (
      <Screen
        testId="whatsapp-signup-expired"
        footer={
          <>
            <p className="text-center text-xs text-[#111B21]/60">O link vale por 30 minutos e só funciona uma vez.</p>
            <Button type="button" className="h-12 w-full text-base" disabled={renewing || botDown} onClick={() => void renew()}>
              {renewing ? <Spinner /> : <WhatsappIcon className="size-5" />}
              Gerar novo código
            </Button>
            <Button asChild variant="link" className="h-11 text-sm">
              <Link href={context.returnTo}>{context.stickerId ? "Voltar para a figurinha" : "Voltar"}</Link>
            </Button>
          </>
        }
      >
        <ExpiredLinkArt className="mx-auto mt-4 w-56" />
        <div className="grid gap-2 text-center">
          <h1 className="text-2xl font-bold tracking-tight">Esse link venceu</h1>
          <p className="text-sm leading-relaxed text-[#111B21]/70">
            {context.stickerId ? "Sua figurinha continua publicada. " : null}Gere um código novo para entrar.
          </p>
        </div>
        <Steps />
      </Screen>
    )
  }

  const waiting = view === "waiting"
  const help = view === "help"
  const sent = state === "enviado"

  let footnote: ReactNode = <p className="text-center text-xs text-[#111B21]/60">O link vale por 30 minutos e só funciona uma vez.</p>
  if (help) footnote = <p className="text-center text-xs text-[#111B21]/60">Depois de enviar, volte para cá.</p>
  if (waiting && !sent) {
    footnote = (
      <p className="flex flex-wrap items-center justify-center gap-x-1.5 text-center text-xs text-[#111B21]/60">
        Não chegou?
        <button type="button" onClick={() => void copy()} className="font-semibold text-[#008069] underline-offset-2 hover:underline">
          Copiar o código
        </button>
        ·
        <button type="button" onClick={() => open("reenvio")} className="font-semibold text-[#008069] underline-offset-2 hover:underline">
          Enviar de novo
        </button>
      </p>
    )
  }
  if (botDown) {
    footnote = (
      <button type="button" onClick={recheckBotStatus} className={`${LINK} justify-self-center text-xs`}>
        Tentar de novo
      </button>
    )
  }

  let action: ReactNode
  if (botDown) {
    action = (
      <Button type="button" disabled className="h-12 w-full text-base">
        <WhatsappIcon className="size-5" />
        Abrir o WhatsApp
      </Button>
    )
  } else if (help) {
    action = (
      <Button asChild className="h-12 w-full text-base">
        <a
          href={webHref(pending.href)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            track("cadastro_metodo", { metodo: "whatsapp_web", lugar: place })
            onChange({ ...pending, openedAt: Date.now() })
            setView("waiting")
          }}
        >
          <WhatsappIcon className="size-5" />
          Abrir no navegador
        </a>
      </Button>
    )
  } else if ((waiting || view === "opening") && !stopped && !sent) {
    action = (
      <Button type="button" disabled aria-busy className="h-12 w-full text-base disabled:opacity-60">
        <Spinner />
        Esperando a confirmação…
      </Button>
    )
  } else if (stopped && !sent) {
    action = (
      <Button
        type="button"
        className="h-12 w-full text-base"
        onClick={() => {
          setStopped(false)
          setRound((value) => value + 1)
          void check()
        }}
      >
        Já enviei, conferir de novo
      </Button>
    )
  } else {
    action = (
      <Button type="button" data-testid="whatsapp-entry-open" className="h-12 w-full text-base" onClick={() => open("botao")}>
        <WhatsappIcon className="size-5" />
        Abrir o WhatsApp
      </Button>
    )
  }

  return (
    <Screen testId="whatsapp-signup-activate" footer={<>{footnote}{action}{changeNumber}</>}>
      <Heading
        badge={view === "intro" ? "Última etapa" : undefined}
        title={waiting ? "Esperando a confirmação" : "Falta só ativar seu número"}
        lead={
          waiting ? (
            "Depois de enviar a mensagem, toque no link que o bot responder. Esta tela entra sozinha em seguida."
          ) : (
            <>
              Envie esta mensagem pelo WhatsApp do <strong className="tabular-nums">{phone}</strong>. Ela já vai escrita: é
              só tocar em enviar.
            </>
          )
        }
      />
      {botDown ? <BotDownNotice /> : null}
      {state === "numero_diferente" ? (
        <p role="alert" className="rounded-2xl bg-[#FDECEC] px-3 py-2.5 text-sm leading-relaxed text-[#7a1717]">
          A mensagem chegou de outro número. Corrija o celular ou envie pelo {phone}.
        </p>
      ) : null}
      {sent ? (
        <p role="status" className="rounded-2xl bg-[#E6FFDA] px-3 py-2.5 text-sm font-semibold text-[#103928]">
          Respondemos no WhatsApp. Toque no link da conversa: esta tela entra sozinha em seguida.
        </p>
      ) : null}
      {help ? (
        <div data-testid="whatsapp-entry-help" className="grid gap-3 rounded-[1.75rem] bg-white p-4 ring-1 ring-[#111B21]/8">
          <div className="grid gap-1">
            <p className="font-bold">Não abriu o WhatsApp?</p>
            <p className="text-sm text-[#111B21]/70">Copie o código e envie para o nosso número, pelo {phone}.</p>
          </div>
          <div className="flex items-center gap-2">
            <p className="flex h-12 min-w-0 flex-1 items-center rounded-full bg-[#FCF5EB] px-4 font-bold tracking-wide tabular-nums select-all">
              {code}
            </p>
            <Button type="button" variant="outline" className="h-12 px-5 text-base" onClick={() => void copy()}>
              Copiar
            </Button>
          </div>
        </div>
      ) : (
        <>
          <ChatPreview code={code} text={pending.text} sent={sent} />
          <Steps current={sent ? 1 : 0} />
        </>
      )}
    </Screen>
  )
}

/** Os três passos da ativação. `current` destaca o passo em que a pessoa está. */
export function Steps({ current }: { current?: number }) {
  const steps = ["Toque em enviar no WhatsApp", "Toque no link que o bot responder", "Volte aqui: a conta entra sozinha"]
  return (
    <ol className="grid gap-3 rounded-[1.75rem] bg-white p-4 ring-1 ring-[#111B21]/8">
      {steps.map((step, index) => (
        <li key={step} className={`flex items-center gap-3 text-sm ${index === current ? "font-semibold" : ""}`}>
          <span
            className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold ${
              index === current ? "bg-[#25D366] text-white" : "bg-[#E6FFDA] text-[#103928]"
            }`}
          >
            {index + 1}
          </span>
          {step}
        </li>
      ))}
    </ol>
  )
}

/** Primeiro acesso, no mesmo navegador em que a pessoa criou a figurinha: recebe agora ou volta para ela. */
function Activated({ stickerId, returnTo }: { stickerId: string; returnTo: string }) {
  const botNumber = useBotNumber()
  const { accountPerDay } = readQuotaConfig()
  const botHref = soundStickerChatHref(stickerId, botNumber)
  return (
    <Screen
      testId="whatsapp-entry-done"
      footer={
        <>
          {botHref ? (
            <Button asChild className="h-12 w-full text-base">
              <a
                href={botHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => track("bot_pedido_aberto", { lugar: "conta_ativada" })}
              >
                <WhatsappIcon className="size-5" />
                Receber no WhatsApp
              </a>
            </Button>
          ) : null}
          <Button asChild variant="outline" className="h-12 w-full text-base">
            {/* O receber já está logo acima: voltar não manda de novo sozinho. */}
            <Link href={withoutResumeSend(returnTo)}>Voltar para a figurinha</Link>
          </Button>
        </>
      }
    >
      <div role="status" className="grid gap-2 pt-6 text-center">
        <h1 className="text-2xl font-bold tracking-tight">Conta ativada!</h1>
        <p className="text-sm text-[#111B21]/70">
          Você tem até {accountPerDay} envios grátis por dia, com marca d&apos;água.
        </p>
        <Link href="/creditos?origem=conta_ativada" className={LINK}>
          Quer mandar sem marca d&apos;água? {cheapestOfferLabel()}
        </Link>
      </div>
    </Screen>
  )
}
