"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { CircleCheckIcon } from "@/components/icons/circle-check"
import { EyeIcon } from "@/components/icons/eye"
import { EyeOffIcon } from "@/components/icons/eye-off"
import { Spinner } from "@/components/icons/spinner"
import { EmailField } from "@/components/auth/email-field"
import { PasswordStrength } from "@/components/auth/password-strength"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ageRange, analyticsPath, track } from "@/lib/analytics"
import { authClient, authErrorMessage } from "@/lib/auth-client"
import { safeReturnPath } from "@/lib/return-path"
import { sessionEntryPath } from "@/lib/session-entry"
import {
  formatPhone,
  MAX_NAME,
  MIN_AGE,
  normalizeAge,
  normalizeFullName,
  normalizePhone,
  SIGN_UP_MESSAGES,
  signUpFieldOk,
  signUpProblems,
  type SignUpField,
} from "@/lib/signup-rules"

type Mode = "entrar" | "cadastro"
type Errors = Partial<Record<SignUpField, string>>

const FIELD_BY_CODE: Record<string, SignUpField> = {
  INVALID_NAME: "name",
  INVALID_EMAIL: "email",
  INVALID_PHONE: "phone",
  INVALID_AGE: "age",
  INVALID_PASSWORD: "password",
  PASSWORD_TOO_SHORT: "password",
  USER_ALREADY_EXISTS: "email",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "email",
}

/**
 * Login e cadastro por e-mail e senha (Better Auth), o mesmo fluxo do Comandas Digitais.
 * O cadastro pede nome completo, celular com DDD e idade, e mostra a força da senha com dicas.
 * Cada campo é conferido ao sair dele: erro embaixo, ✓ no rótulo quando está certo.
 */
export function AuthForm({
  mode,
  returnTo,
  initialPhone,
  whatsappLink = false,
  secondary = false,
}: {
  mode: Mode
  returnTo?: string
  /** Celular já conhecido (link de um toque do bot), no formato da máscara. */
  initialPhone?: string
  /** Veio pelo link de um toque: o link para o outro formulário mantém o "whatsapp=1". */
  whatsappLink?: boolean
  /** O WhatsApp é o caminho principal da página: o botão do e-mail fica contornado, sem disputar o verde. */
  secondary?: boolean
}) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [errors, setErrors] = useState<Errors>({})
  const [valid, setValid] = useState<Partial<Record<SignUpField, boolean>>>(() =>
    initialPhone ? { phone: signUpFieldOk("phone", initialPhone) } : {},
  )
  const [showPassword, setShowPassword] = useState(false)
  const [password, setPassword] = useState("")
  const [phone, setPhone] = useState(initialPhone ?? "")
  /** E-mail para onde foi o link de confirmação, depois do cadastro. */
  const [sentTo, setSentTo] = useState<string | null>(null)
  const strengthId = useId()
  const hintId = useId()
  const destination = sessionEntryPath(safeReturnPath(returnTo) ?? "/")
  const volta = analyticsPath(destination)
  const signingUp = mode === "cadastro"
  const started = useRef(false)

  // Uma vez por formulário aberto. O token de /whatsapp/<token> não vai na propriedade.
  useEffect(() => {
    if (started.current) return
    started.current = true
    track(signingUp ? "cadastro_iniciado" : "login_iniciado", { volta })
  }, [signingUp, volta])

  /** Ao sair do campo: mostra o erro se tiver algo escrito errado. Enquanto digita: só limpa o erro. */
  function check(field: SignUpField, value: string, final: boolean) {
    if (!signingUp) return
    const ok = signUpFieldOk(field, value)
    setValid((current) => ({ ...current, [field]: ok }))
    if (ok || !value.trim()) {
      setErrors((current) => ({ ...current, [field]: undefined }))
    } else if (final) {
      setErrors((current) => ({ ...current, [field]: SIGN_UP_MESSAGES[field] }))
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const email = String(data.get("email") ?? "").trim()
    const body = {
      name: String(data.get("name") ?? ""),
      email,
      phone: String(data.get("phone") ?? ""),
      age: String(data.get("age") ?? ""),
      password,
    }
    setError(null)
    if (signingUp) {
      const problems = signUpProblems(body)
      setErrors(Object.fromEntries(problems.map((field) => [field, SIGN_UP_MESSAGES[field]])))
      const typedAge = Number(body.age.trim())
      if (problems.includes("age") && Number.isInteger(typedAge) && typedAge > 0 && typedAge < MIN_AGE) {
        track("cadastro_idade_barrada", { faixa_idade: ageRange(typedAge) })
      }
      if (problems.length) {
        document.getElementById(`auth-${problems[0]}`)?.focus()
        return
      }
    }
    setLoading(true)
    try {
      const result = signingUp
        ? await authClient.signUp.email({
            email,
            password,
            name: normalizeFullName(body.name)!,
            phone: normalizePhone(body.phone)!,
            age: normalizeAge(body.age)!,
            callbackURL: destination,
          })
        : await authClient.signIn.email({ email, password, callbackURL: destination })
      if (result.error) {
        const field = result.error.code ? FIELD_BY_CODE[result.error.code] : undefined
        if (signingUp && field) {
          setErrors({ [field]: authErrorMessage(result.error) })
          setValid((current) => ({ ...current, [field]: false }))
          document.getElementById(`auth-${field}`)?.focus()
        } else {
          setError(authErrorMessage(result.error))
        }
        return
      }
      // cadastro_concluido e login_concluido saem do servidor, com o id da conta: o clique some se a página troca antes do envio.
      // Com confirmação de e-mail ligada, o cadastro não abre sessão: falta tocar no link do e-mail.
      if (signingUp && !result.data?.token) {
        setSentTo(email)
        return
      }
      router.replace(destination)
      router.refresh()
    } catch {
      setError("Sem conexão. Confere a internet e tenta de novo.")
    } finally {
      setLoading(false)
    }
  }

  // O "whatsapp=1" segue para o outro formulário: quem já tem conta entra e o WhatsApp do link é confirmado na volta.
  const otherHref = `/${signingUp ? "entrar" : "cadastro"}?${[
    returnTo ? `volta=${encodeURIComponent(destination)}` : "",
    whatsappLink ? "whatsapp=1" : "",
  ]
    .filter(Boolean)
    .join("&")}`.replace(/\?$/, "")
  const field = (name: SignUpField) => ({ error: errors[name] ?? null, ok: signingUp && Boolean(valid[name]) })

  if (sentTo) {
    return (
      <div role="status" className="grid gap-4 rounded-[1.75rem] bg-white p-6 text-center ring-1 ring-[#111B21]/8">
        <h2 className="text-xl font-bold">Confirme seu e-mail</h2>
        <p className="text-sm leading-relaxed text-[#111B21]/70">
          Mandamos um link para <strong className="break-all text-[#111B21]">{sentTo}</strong>. Toque nele para
          entrar. Não chegou? Confira o spam ou tente entrar de novo: mandamos outro.
        </p>
        <Link href={`/entrar${returnTo ? `?volta=${encodeURIComponent(destination)}` : ""}`} className="font-semibold text-[#008069] underline-offset-4 hover:underline">
          Ir para o login
        </Link>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      {signingUp ? (
        <Field id="auth-name" label="Nome completo" {...field("name")}>
          <Input
            id="auth-name"
            name="name"
            autoComplete="name"
            autoCapitalize="words"
            enterKeyHint="next"
            maxLength={MAX_NAME}
            required
            onChange={(event) => check("name", event.target.value, false)}
            onBlur={(event) => check("name", event.target.value, true)}
            aria-invalid={Boolean(errors.name) || undefined}
            className={fieldClass}
            placeholder="Nome e sobrenome"
          />
        </Field>
      ) : null}

      <Field id="auth-email" label="E-mail" {...field("email")}>
        <EmailField
          id="auth-email"
          className={fieldClass}
          invalid={Boolean(errors.email)}
          onCheck={(value, final) => check("email", value, final)}
        />
      </Field>

      {signingUp ? (
        <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-3">
          <Field id="auth-phone" label="Celular (o do seu WhatsApp)" {...field("phone")} error={null} invalid={Boolean(errors.phone)}>
            <Input
              id="auth-phone"
              name="phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              enterKeyHint="next"
              required
              value={phone}
              onChange={(event) => {
                const next = formatPhone(event.target.value)
                setPhone(next)
                check("phone", next, false)
              }}
              onBlur={(event) => check("phone", event.target.value, true)}
              aria-invalid={Boolean(errors.phone) || undefined}
              aria-describedby={hintId}
              className={fieldClass}
              placeholder="(11) 91234-5678"
            />
          </Field>
          <Field id="auth-age" label="Idade" {...field("age")} error={null} invalid={Boolean(errors.age)}>
            <Input
              id="auth-age"
              name="age"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={3}
              enterKeyHint="next"
              required
              onChange={(event) => {
                event.target.value = event.target.value.replace(/\D/g, "")
                check("age", event.target.value, false)
              }}
              onBlur={(event) => check("age", event.target.value, true)}
              aria-invalid={Boolean(errors.age) || undefined}
              aria-describedby={hintId}
              className={fieldClass}
              placeholder="Anos"
            />
          </Field>
          {/* Erros de celular e idade na largura toda: na coluna estreita da idade a frase quebraria em várias linhas. */}
          {errors.phone || errors.age ? (
            <div role="alert" className="col-span-2 -mt-1 grid gap-1 text-sm leading-snug text-[#B42318]">
              {errors.phone ? <p id="auth-phone-error">{errors.phone}</p> : null}
              {errors.age ? <p id="auth-age-error">{errors.age}</p> : null}
            </div>
          ) : null}
          <p id={hintId} className="col-span-2 -mt-1.5 text-xs leading-relaxed text-[#111B21]/55">
            Use o número do WhatsApp com DDD: depois do cadastro, você ativa a conta mandando uma mensagem ao bot por
            ele. Celular e idade ficam só na sua conta e não aparecem no site. É preciso ter {MIN_AGE} anos ou mais.
          </p>
        </div>
      ) : null}

      <Field id="auth-password" label="Senha" {...field("password")}>
        <div className="relative">
          <Input
            id="auth-password"
            name="password"
            type={showPassword ? "text" : "password"}
            required
            maxLength={128}
            autoComplete={signingUp ? "new-password" : "current-password"}
            enterKeyHint="go"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
              check("password", event.target.value, false)
            }}
            onBlur={(event) => check("password", event.target.value, true)}
            aria-invalid={Boolean(errors.password) || undefined}
            aria-describedby={signingUp ? strengthId : undefined}
            className={`${fieldClass} pr-12`}
            placeholder={signingUp ? "Crie uma senha forte" : "Sua senha"}
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? "Esconder a senha" : "Mostrar a senha"}
            aria-pressed={showPassword}
            className="absolute inset-y-0 right-1 grid w-10 place-items-center rounded-full text-[#111B21]/60 hover:text-[#111B21]"
          >
            {/* O ícone mostra o que o toque faz: olho riscado esconde, olho aberto mostra. */}
            <AnimatedIcon key={String(showPassword)} icon={showPassword ? EyeOffIcon : EyeIcon} />
          </button>
        </div>
        {signingUp ? (
          <PasswordStrength password={password} id={strengthId} />
        ) : (
          <Link href="/esqueci-senha" className="justify-self-end text-sm font-semibold text-[#008069] underline-offset-4 hover:underline">
            Esqueci a senha
          </Link>
        )}
      </Field>

      {error ? (
        <p role="alert" className="rounded-2xl bg-[#FDECEC] px-4 py-3 text-sm text-[#7a1717]">
          {error}
        </p>
      ) : null}

      <div className="grid gap-3">
        <Button type="submit" variant={secondary ? "outline" : "default"} className="h-12 w-full text-base" disabled={loading} aria-busy={loading}>
          {loading ? <Spinner /> : null}
          {loading ? (signingUp ? "Criando sua conta…" : "Entrando…") : signingUp ? "Criar conta" : "Entrar"}
        </Button>
        {signingUp ? (
          <p className="text-center text-xs leading-relaxed text-[#111B21]/55">
            Ao criar a conta, você concorda com os{" "}
            <Link href="/termos" className="font-semibold text-[#008069] underline-offset-4 hover:underline">
              Termos de Uso
            </Link>{" "}
            e a{" "}
            <Link href="/privacidade" className="font-semibold text-[#008069] underline-offset-4 hover:underline">
              Política de Privacidade
            </Link>
            .
          </p>
        ) : null}
      </div>

      <p className="text-center text-sm text-[#111B21]/70">
        {signingUp ? "Já tem conta? " : "Ainda não tem conta? "}
        <Link href={otherHref} className="font-semibold text-[#008069] underline-offset-4 hover:underline">
          {signingUp ? "Entrar" : "Criar conta"}
        </Link>
      </p>
    </form>
  )
}

function Field({
  id,
  label,
  error,
  ok,
  invalid,
  children,
}: {
  id: string
  label: string
  error: string | null
  ok?: boolean
  /** Erro mostrado fora do campo (celular e idade): só esconde o ✓. */
  invalid?: boolean
  children: ReactNode
}) {
  return (
    <div className="grid min-w-0 content-start gap-2">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        {ok && !error && !invalid ? (
          <span className="text-[#008069]">
            <AnimatedIcon icon={CircleCheckIcon} size={16} autoplay />
            <span className="sr-only">Preenchido certo</span>
          </span>
        ) : null}
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm leading-snug text-[#B42318]">
          {error}
        </p>
      ) : null}
    </div>
  )
}

const fieldClass = "h-12 rounded-2xl bg-white px-4 text-base aria-invalid:border-[#B42318]"
