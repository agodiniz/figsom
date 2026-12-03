"use client"

import { ArrowRight, Bot, Check, Copy, RotateCcw, SendHorizontal, Smartphone } from "lucide-react"
import Link from "next/link"
import { useEffect, useState, type FormEvent, type ReactNode } from "react"
import { toast } from "sonner"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { Spinner } from "@/components/icons/spinner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useBotDown } from "@/hooks/use-bot-down"
import { usePhoneState } from "@/hooks/use-phone-status"
import { authClient, authErrorMessage } from "@/lib/auth-client"
import { displayPhone, PHONE_CODE_PREFIX, phoneConfirmText } from "@/lib/phone-code"
import { ensureConfirmation, markOpened, setPhone, type PhoneConfirmation } from "@/lib/phone-status"
import { formatPhone, normalizePhone, SIGN_UP_MESSAGES } from "@/lib/signup-rules"
import { cn } from "@/lib/utils"

/** Depois disso sem confirmar, aparece o "Não funcionou?". */
const HELP_AFTER_MS = 20_000
const timeFormat = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" })

/**
 * Passo a passo da confirmação. O teste com usuários mostrou que "código" confunde (a pessoa espera receber um
 * SMS), então a tela fala em "mensagem pronta" e deixa claro quem envia para quem. O código só aparece no
 * "Não funcionou?", dentro da mensagem para copiar.
 */
export function WhatsappConfirmPanel({ onDone }: { onDone?: () => void }) {
  const state = usePhoneState()
  const botDown = useBotDown()
  const [editing, setEditing] = useState(false)
  const { verified, phone, confirmation, error } = state

  // Prepara a mensagem assim que o painel aparece: o botão vira um link comum, que abre o WhatsApp no primeiro toque.
  useEffect(() => {
    if (verified === false && phone && !editing && !confirmation) void ensureConfirmation()
  }, [verified, phone, editing, confirmation])

  if (verified === null) {
    return (
      <div className="grid h-40 place-items-center" role="status" aria-label="Carregando">
        <Spinner />
      </div>
    )
  }

  if (verified) return <Confirmed phone={phone} onDone={onDone} />

  if (editing || !phone) {
    return <PhoneForm phone={phone} onCancel={phone ? () => setEditing(false) : undefined} onSaved={() => setEditing(false)} />
  }

  const opened = Boolean(confirmation?.openedAt)

  return (
    <div className="grid gap-4">
      <Direction phone={phone} />

      <ol className="grid gap-3 text-[15px] leading-snug">
        <Step n={1} state={opened ? "done" : "current"}>
          Toque no botão verde aqui embaixo.
        </Step>
        <Step n={2} state={opened ? "current" : "todo"}>
          O WhatsApp abre com a mensagem <strong>já escrita</strong>. Não precisa digitar nada:{" "}
          <strong className="whitespace-nowrap">só aperte enviar ➤</strong>
          <MessagePreview confirmation={confirmation} />
        </Step>
        <Step n={3} state="todo">
          Volte para cá. A confirmação aparece sozinha.
        </Step>
      </ol>

      {state.expired && !opened ? (
        <p role="status" className="rounded-2xl bg-[#FFF3D6] px-3 py-2 text-sm text-[#5c3d00]">
          A mensagem anterior venceu antes de chegar ao bot. Preparamos outra: é só enviar esta.
        </p>
      ) : null}

      {confirmation ? (
        <a
          href={confirmation.href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={markOpened}
          data-testid="whatsapp-confirm-open"
          className="inline-flex h-14 touch-manipulation items-center justify-center gap-2.5 rounded-full bg-[#25D366] px-5 text-base font-bold text-[#103928] outline-none hover:bg-[#1ebe5d] focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
        >
          <WhatsappIcon className="size-6" />
          {opened ? "Abrir o WhatsApp de novo" : "Abrir o WhatsApp e enviar"}
        </a>
      ) : error ? (
        <Button type="button" className="h-14 text-base" onClick={() => void ensureConfirmation()}>
          <RotateCcw className="size-5" />
          Tentar de novo
        </Button>
      ) : (
        <Button type="button" className="h-14 text-base" disabled>
          <Spinner />
          Preparando a mensagem…
        </Button>
      )}

      {error ? (
        <p role="alert" className="text-sm text-[#B42318]">
          {error}
        </p>
      ) : null}

      {confirmation?.openedAt ? <Waiting key={confirmation.openedAt} confirmation={confirmation} phone={phone} /> : null}

      {botDown ? (
        <p className="text-xs text-[#111B21]/60">Nosso número está instável agora. Se a confirmação demorar, tente de novo em alguns minutos.</p>
      ) : null}

      <button
        type="button"
        onClick={() => setEditing(true)}
        className="justify-self-start text-sm font-semibold text-[#008069] underline-offset-4 hover:underline"
      >
        {phone} não é seu número? Trocar
      </button>
    </div>
  )
}

/** Quem manda para quem: o desenho que faltava para não parecer "vou receber um código". */
function Direction({ phone }: { phone: string }) {
  return (
    <div className="grid gap-2 rounded-2xl bg-white p-3 ring-1 ring-[#111B21]/8">
      <div className="flex items-center gap-2 text-center">
        <div className="grid min-w-0 flex-1 justify-items-center gap-0.5">
          <span className="grid size-10 place-items-center rounded-full bg-[#E6FFDA] text-[#008069]">
            <Smartphone className="size-5" aria-hidden="true" />
          </span>
          <span className="text-xs font-semibold">Seu WhatsApp</span>
          <span className="truncate text-xs text-[#111B21]/60 tabular-nums">{phone}</span>
        </div>
        <div className="grid shrink-0 justify-items-center text-[11px] font-semibold text-[#008069]">
          <span>você envia</span>
          <ArrowRight className="size-5" aria-hidden="true" />
        </div>
        <div className="grid min-w-0 flex-1 justify-items-center gap-0.5">
          <span className="grid size-10 place-items-center rounded-full bg-[#103928] text-white">
            <Bot className="size-5" aria-hidden="true" />
          </span>
          <span className="text-xs font-semibold">Nosso bot</span>
          <span className="text-xs text-[#111B21]/60">confirma na hora</span>
        </div>
      </div>
      <p className="text-center text-sm font-semibold text-[#103928]">Você não vai receber SMS nem código.</p>
    </div>
  )
}

function Step({ n, state, children }: { n: number; state: "done" | "current" | "todo"; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span
        aria-hidden="true"
        className={cn(
          "grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold",
          state === "done" && "bg-[#25D366] text-[#103928]",
          state === "current" && "bg-[#103928] text-white",
          state === "todo" && "bg-[#111B21]/8 text-[#111B21]/60",
        )}
      >
        {state === "done" ? <Check className="size-4" /> : n}
      </span>
      <div className={cn("min-w-0 flex-1 pt-0.5", state === "todo" && "text-[#111B21]/70")}>{children}</div>
    </li>
  )
}

/** Como a mensagem aparece no WhatsApp, para a pessoa reconhecer. O código fica escondido: não é para copiar. */
function MessagePreview({ confirmation }: { confirmation: PhoneConfirmation | null }) {
  const masked = confirmation ? confirmation.text.replace(confirmation.code, `${PHONE_CODE_PREFIX}••••••`) : phoneConfirmText("••••••")
  return (
    <div aria-hidden="true" className="mt-2 flex items-end gap-2 rounded-2xl bg-[#EFEAE2] p-2">
      <p className="min-w-0 flex-1 rounded-xl rounded-br-sm bg-[#D9FDD3] px-3 py-2 text-[13px] leading-snug text-[#111B21] shadow-sm">
        {masked}
      </p>
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#00A884] text-white ring-4 ring-[#25D366]/30">
        <SendHorizontal className="size-4" />
      </span>
    </div>
  )
}

/** Depois de abrir o WhatsApp: espera o bot e, se demorar, mostra o que pode ter dado errado. */
function Waiting({ confirmation, phone }: { confirmation: PhoneConfirmation; phone: string }) {
  const [late, setLate] = useState(false)
  useEffect(() => {
    const left = HELP_AFTER_MS - (Date.now() - (confirmation.openedAt ?? Date.now()))
    const timer = window.setTimeout(() => setLate(true), Math.max(0, left))
    return () => window.clearTimeout(timer)
  }, [confirmation.openedAt])

  async function copy() {
    try {
      await navigator.clipboard.writeText(confirmation.text)
      toast.success("Mensagem copiada. Cole na conversa com o bot e envie.")
    } catch {
      toast.error("Não deu para copiar. Toque em “Abrir o WhatsApp de novo”.")
    }
  }

  return (
    <div className="grid gap-3">
      <p role="status" className="flex items-center justify-center gap-2 text-center text-sm font-semibold text-[#103928]">
        <Spinner /> Esperando sua mensagem chegar no bot…
      </p>
      {late ? (
        <div data-testid="whatsapp-confirm-help" className="grid gap-2 rounded-2xl bg-white p-4 text-sm ring-1 ring-[#111B21]/8">
          <p className="font-bold">Não funcionou?</p>
          <ul className="grid list-disc gap-1.5 pl-5 text-[#111B21]/80">
            <li>
              Confira se você <strong>apertou enviar</strong> no WhatsApp.
            </li>
            <li>
              Envie do WhatsApp do número <strong className="tabular-nums">{phone}</strong>. De outro número não vale.
            </li>
            <li>A mensagem vale até {timeFormat.format(confirmation.expiresAt)}.</li>
          </ul>
          <Button type="button" variant="outline" className="mt-1 h-11 justify-self-start px-4" onClick={() => void copy()}>
            <Copy className="size-4" />
            Copiar a mensagem
          </Button>
        </div>
      ) : null}
    </div>
  )
}

function Confirmed({ phone, onDone }: { phone: string | null; onDone?: () => void }) {
  return (
    <div role="status" data-testid="whatsapp-confirmed" className="grid justify-items-center gap-3 py-2 text-center">
      <span className="grid size-16 animate-in place-items-center rounded-full bg-[#25D366] text-[#103928] zoom-in-50 duration-300">
        <Check className="size-9" strokeWidth={3} aria-hidden="true" />
      </span>
      <p className="text-lg font-bold">Conta ativada!</p>
      <p className="text-sm text-[#111B21]/75">
        {phone ? (
          <>
            <strong className="tabular-nums">{phone}</strong> está ligado à sua conta.{" "}
          </>
        ) : null}
        Agora é só pedir figurinhas no WhatsApp.
      </p>
      <div className="grid w-full gap-2">
        <Button asChild className="h-12 text-base">
          <Link href="/criar" onClick={onDone}>
            Criar figurinha
          </Link>
        </Button>
        {onDone ? (
          <Button type="button" variant="ghost" className="h-12 text-base" onClick={onDone}>
            Fechar
          </Button>
        ) : null}
      </div>
    </div>
  )
}

function PhoneForm({ phone, onCancel, onSaved }: { phone: string | null; onCancel?: () => void; onSaved: () => void }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalized = normalizePhone(String(new FormData(event.currentTarget).get("phone") ?? ""))
    if (!normalized) {
      setError(SIGN_UP_MESSAGES.phone)
      return
    }
    setError(null)
    setLoading(true)
    try {
      const result = await authClient.updateUser({ phone: normalized })
      if (result.error) {
        setError(authErrorMessage(result.error))
        return
      }
      setPhone(displayPhone(normalized))
      onSaved()
    } catch {
      setError("Sem conexão. Confere a internet e tenta de novo.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={save} className="grid gap-2" noValidate>
      <Label htmlFor="confirm-phone">Seu celular com DDD (o do WhatsApp)</Label>
      <div className="flex gap-2">
        <Input
          id="confirm-phone"
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          defaultValue={phone ?? ""}
          onChange={(event) => (event.target.value = formatPhone(event.target.value))}
          className="h-12 rounded-2xl bg-white px-4 text-base"
          placeholder="(11) 91234-5678"
          aria-invalid={Boolean(error) || undefined}
        />
        <Button type="submit" className="h-12 px-5" disabled={loading}>
          {loading ? <Spinner /> : null}
          Salvar
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-[#B42318]">
          {error}
        </p>
      ) : null}
      {onCancel ? (
        <button type="button" onClick={onCancel} className="justify-self-start text-sm font-semibold text-[#008069] underline-offset-4 hover:underline">
          Cancelar
        </button>
      ) : null}
    </form>
  )
}
