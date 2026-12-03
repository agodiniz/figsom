"use client"

import { useRouter } from "next/navigation"
import { useEffect, useState, type FormEvent } from "react"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { Spinner } from "@/components/icons/spinner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { authClient, authErrorMessage } from "@/lib/auth-client"
import { displayPhone } from "@/lib/phone-code"
import { formatPhone, normalizePhone, SIGN_UP_MESSAGES } from "@/lib/signup-rules"

const POLL_MS = 4000
const POLL_FOR_MS = 30 * 60_000

type Status = { phone: string | null; verified: boolean }

/**
 * O bot só usa os créditos e as grátis da conta quando o WhatsApp manda o código gerado aqui: assim ninguém
 * liga o número de outra pessoa à própria conta. Enquanto espera, consulta se o bot já confirmou.
 */
export function WhatsappConfirm({ initial, botConfigured }: { initial: Status; botConfigured: boolean }) {
  const router = useRouter()
  const [status, setStatus] = useState(initial)
  const [pending, setPending] = useState<{ code: string; href: string; since: number } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    if (!pending || status.verified) return
    const timer = window.setInterval(async () => {
      if (Date.now() - pending.since > POLL_FOR_MS) {
        window.clearInterval(timer)
        setPending(null)
        return
      }
      const response = await fetch("/api/whatsapp/confirmar", { cache: "no-store" }).catch(() => null)
      const body = (await response?.json().catch(() => null)) as Status | null
      if (response?.ok && body?.verified) {
        setStatus(body)
        setPending(null)
        router.refresh()
      }
    }, POLL_MS)
    return () => window.clearInterval(timer)
  }, [pending, status.verified, router])

  if (status.verified) {
    return (
      <p className="flex items-center gap-2 rounded-2xl bg-[#E6FFDA] px-4 py-3 text-sm text-[#103928]">
        <WhatsappIcon className="size-5 shrink-0 text-[#1DAA61]" />
        <span>
          WhatsApp confirmado{status.phone ? <>: <strong className="tabular-nums">{status.phone}</strong></> : null}. Seus créditos
          valem no bot.
        </span>
      </p>
    )
  }

  async function start() {
    setError(null)
    setLoading(true)
    try {
      const response = await fetch("/api/whatsapp/confirmar", { method: "POST", headers: { "Content-Type": "application/json" } })
      const body = (await response.json().catch(() => ({}))) as { code?: string; href?: string; error?: string }
      if (!response.ok || !body.code || !body.href) {
        setError(body.error ?? "Não deu certo agora. Tenta de novo.")
        return
      }
      setPending({ code: body.code, href: body.href, since: Date.now() })
    } catch {
      setError("Sem conexão. Confere a internet e tenta de novo.")
    } finally {
      setLoading(false)
    }
  }

  async function savePhone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const phone = normalizePhone(String(new FormData(event.currentTarget).get("phone") ?? ""))
    if (!phone) {
      setError(SIGN_UP_MESSAGES.phone)
      return
    }
    setError(null)
    setLoading(true)
    try {
      const result = await authClient.updateUser({ phone })
      if (result.error) {
        setError(authErrorMessage(result.error))
        return
      }
      setStatus({ phone: displayPhone(phone), verified: false })
      setPending(null)
      setEditing(false)
    } catch {
      setError("Sem conexão. Confere a internet e tenta de novo.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <section aria-labelledby="confirm-whatsapp" className="grid gap-3 rounded-[1.75rem] bg-[#FCF5EB] p-5 ring-1 ring-[#111B21]/8">
      <h2 id="confirm-whatsapp" className="flex items-center gap-2 text-lg font-bold">
        <WhatsappIcon className="size-5 text-[#1DAA61]" />
        Confirme seu WhatsApp
      </h2>
      <p className="text-sm leading-relaxed text-[#111B21]/75">
        Para o bot usar seus créditos e suas grátis do dia, mande um código pelo WhatsApp do celular da conta
        {status.phone ? (
          <>
            {" "}
            (<strong className="tabular-nums">{status.phone}</strong>)
          </>
        ) : null}
        . É uma vez só.
      </p>

      {editing ? (
        <form onSubmit={savePhone} className="grid gap-2" noValidate>
          <Label htmlFor="confirm-phone">Celular com DDD</Label>
          <div className="flex gap-2">
            <Input
              id="confirm-phone"
              name="phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              defaultValue={status.phone ?? ""}
              onChange={(event) => (event.target.value = formatPhone(event.target.value))}
              className="h-11 rounded-2xl bg-white px-4 text-base"
              placeholder="(11) 91234-5678"
            />
            <Button type="submit" className="h-11" disabled={loading}>
              Salvar
            </Button>
          </div>
        </form>
      ) : pending ? (
        <div className="grid gap-2">
          <a
            href={pending.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#25D366] px-5 font-bold text-[#103928] hover:bg-[#1ebe5d]"
          >
            <WhatsappIcon className="size-5" />
            Abrir o WhatsApp e enviar
          </a>
          <p role="status" className="flex items-center justify-center gap-2 text-center text-xs text-[#111B21]/60">
            <Spinner /> Esperando a mensagem com o código <strong className="font-mono">{pending.code}</strong> (vale 30 minutos).
          </p>
        </div>
      ) : (
        <Button type="button" onClick={start} className="h-12 w-full text-base" disabled={loading || !botConfigured || !status.phone}>
          {loading ? <Spinner /> : null}
          Confirmar pelo WhatsApp
        </Button>
      )}

      {error ? (
        <p role="alert" className="text-sm text-[#B42318]">
          {error}
        </p>
      ) : null}
      {!botConfigured ? <p className="text-xs text-[#111B21]/60">O bot do WhatsApp ainda não está configurado.</p> : null}
      <button
        type="button"
        onClick={() => {
          setEditing((value) => !value)
          setError(null)
        }}
        className="justify-self-start text-sm font-semibold text-[#008069] underline-offset-4 hover:underline"
      >
        {editing ? "Cancelar" : status.phone ? "Celular errado? Trocar" : "Cadastrar celular"}
      </button>
    </section>
  )
}
