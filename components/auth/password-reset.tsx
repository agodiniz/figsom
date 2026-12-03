"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useId, useState, type FormEvent } from "react"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { EyeIcon } from "@/components/icons/eye"
import { EyeOffIcon } from "@/components/icons/eye-off"
import { Spinner } from "@/components/icons/spinner"
import { EmailField } from "@/components/auth/email-field"
import { PasswordStrength } from "@/components/auth/password-strength"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { authClient, authErrorMessage } from "@/lib/auth-client"
import { passwordStrength, SIGN_UP_MESSAGES } from "@/lib/signup-rules"

const fieldClass = "h-12 rounded-2xl bg-white px-4 text-base aria-invalid:border-[#B42318]"

/** Pede o link de nova senha. A resposta é a mesma com ou sem conta: não revela quais e-mails existem. */
export function ForgotPasswordForm() {
  const [loading, setLoading] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      setError(SIGN_UP_MESSAGES.email)
      return
    }
    setError(null)
    setLoading(true)
    try {
      const result = await authClient.requestPasswordReset({ email, redirectTo: "/redefinir-senha" })
      if (result.error) setError(authErrorMessage(result.error))
      else setSentTo(email)
    } catch {
      setError("Sem conexão. Confere a internet e tenta de novo.")
    } finally {
      setLoading(false)
    }
  }

  if (sentTo) {
    return (
      <p role="status" className="rounded-[1.75rem] bg-white p-6 text-center text-sm leading-relaxed text-[#111B21]/70 ring-1 ring-[#111B21]/8">
        Se existir uma conta com <strong className="break-all text-[#111B21]">{sentTo}</strong>, chega um e-mail com o
        link para criar a nova senha. Confira também o spam. O link vale por 1 hora.
      </p>
    )
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      <div className="grid gap-2">
        <Label htmlFor="reset-email">E-mail da conta</Label>
        <EmailField id="reset-email" className={fieldClass} invalid={Boolean(error)} />
      </div>
      {error ? (
        <p role="alert" className="rounded-2xl bg-[#FDECEC] px-4 py-3 text-sm text-[#7a1717]">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="h-12 w-full text-base" disabled={loading} aria-busy={loading}>
        {loading ? <Spinner /> : null}
        {loading ? "Mandando…" : "Mandar o link"}
      </Button>
      <p className="text-center text-sm text-[#111B21]/70">
        Lembrou?{" "}
        <Link href="/entrar" className="font-semibold text-[#008069] underline-offset-4 hover:underline">
          Entrar
        </Link>
      </p>
    </form>
  )
}

/** Cria a nova senha com o token do link do e-mail. Todas as sessões abertas da conta são encerradas. */
export function ResetPasswordForm({ token, invalid }: { token: string | null; invalid: boolean }) {
  const router = useRouter()
  const [password, setPassword] = useState("")
  const [show, setShow] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const strengthId = useId()

  if (!token || invalid) {
    return (
      <div role="alert" className="grid gap-3 rounded-[1.75rem] bg-white p-6 text-center text-sm ring-1 ring-[#111B21]/8">
        <p>Esse link expirou ou já foi usado.</p>
        <Link href="/esqueci-senha" className="font-semibold text-[#008069] underline-offset-4 hover:underline">
          Pedir outro link
        </Link>
      </div>
    )
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!passwordStrength(password).acceptable) {
      setError(SIGN_UP_MESSAGES.password)
      return
    }
    setError(null)
    setLoading(true)
    try {
      const result = await authClient.resetPassword({ newPassword: password, token: token! })
      if (result.error) {
        setError(authErrorMessage(result.error))
        return
      }
      router.replace("/entrar?senha=nova")
    } catch {
      setError("Sem conexão. Confere a internet e tenta de novo.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      <div className="grid gap-2">
        <Label htmlFor="reset-password">Nova senha</Label>
        <div className="relative">
          <Input
            id="reset-password"
            name="password"
            type={show ? "text" : "password"}
            required
            maxLength={128}
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={strengthId}
            className={`${fieldClass} pr-12`}
            placeholder="Crie uma senha forte"
          />
          <button
            type="button"
            onClick={() => setShow((value) => !value)}
            aria-label={show ? "Esconder a senha" : "Mostrar a senha"}
            aria-pressed={show}
            className="absolute inset-y-0 right-1 grid w-10 place-items-center rounded-full text-[#111B21]/60 hover:text-[#111B21]"
          >
            <AnimatedIcon key={String(show)} icon={show ? EyeOffIcon : EyeIcon} />
          </button>
        </div>
        <PasswordStrength password={password} id={strengthId} />
      </div>
      {error ? (
        <p role="alert" className="rounded-2xl bg-[#FDECEC] px-4 py-3 text-sm text-[#7a1717]">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="h-12 w-full text-base" disabled={loading} aria-busy={loading}>
        {loading ? <Spinner /> : null}
        {loading ? "Salvando…" : "Salvar nova senha"}
      </Button>
    </form>
  )
}
