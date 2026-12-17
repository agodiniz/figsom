/**
 * Regras do cadastro, sem dependências de servidor: o formulário, o Better Auth e os testes usam as mesmas.
 */

export const MIN_AGE = 18
export const MAX_AGE = 120
export const MAX_NAME = 80

/** Campos extras do usuário no Better Auth. Coluna no banco: sql/006_user_profile.sql. */
export const USER_FIELDS = {
  phone: { type: "string", required: true, input: true },
  age: { type: "number", required: true, input: true },
  /** Celular confirmado pelo próprio WhatsApp (o bot marca). Ninguém muda pelo site: input false. */
  phoneVerified: { type: "boolean", required: false, input: false, defaultValue: false },
} as const

/* Nome completo */

const NAME_PART = /^[\p{L}][\p{L}'’.-]*$/u

/** Nome e sobrenome, espaços colapsados. Null se faltar sobrenome ou tiver caractere estranho. */
export function normalizeFullName(input: unknown): string | null {
  if (typeof input !== "string") return null
  const name = input.replace(/\s+/g, " ").trim()
  if (!name || Array.from(name).length > MAX_NAME) return null
  const parts = name.split(" ")
  if (parts.length < 2 || !parts.every((part) => NAME_PART.test(part))) return null
  if (parts.filter((part) => Array.from(part).length >= 2).length < 2) return null
  return name
}

/* Celular */

/**
 * Só dígitos do celular, sem o +55 e sem o 0 de interurbano, até 11. Aceita "+55 11 91234-5678", "011 91234-5678",
 * "(11) 91234-5678" e o número colado de um contato.
 */
export function phoneDigits(input: string): string {
  let digits = input.replace(/\D/g, "").replace(/^0+/, "")
  if (digits.length > 11 && digits.startsWith("55")) digits = digits.slice(2)
  return digits.slice(0, 11)
}

/** Máscara enquanto digita: "(11) 91234-5678". */
export function formatPhone(input: string): string {
  const digits = phoneDigits(input)
  if (!digits) return ""
  if (digits.length <= 2) return `(${digits}`
  const ddd = digits.slice(0, 2)
  const rest = digits.slice(2)
  if (rest.length <= 4) return `(${ddd}) ${rest}`
  if (rest.length <= 8) return `(${ddd}) ${rest.slice(0, 4)}-${rest.slice(4)}`
  return `(${ddd}) ${rest.slice(0, 5)}-${rest.slice(5)}`
}

/** Celular brasileiro (DDD + 9 + 8 dígitos) no formato que o banco guarda: "5511912345678". */
export function normalizePhone(input: unknown): string | null {
  if (typeof input !== "string") return null
  let digits = phoneDigits(input)
  // Celular escrito do jeito antigo, sem o 9 da frente: (11) 8123-4567. Fixo (2 a 5) não recebe WhatsApp do bot.
  if (/^[1-9][1-9][6-9]\d{7}$/.test(digits)) digits = `${digits.slice(0, 2)}9${digits.slice(2)}`
  if (!/^[1-9][1-9]9\d{8}$/.test(digits)) return null
  return `55${digits}`
}

export type PhoneProblem = "sem_ddd" | "curto" | "fixo" | "invalido"

/** O que falta no número digitado, para a mensagem dizer exatamente o que corrigir. Null se está certo. */
export function phoneProblem(input: string): PhoneProblem | null {
  if (normalizePhone(input)) return null
  const digits = phoneDigits(input)
  if (/^9\d{7,8}$/.test(digits)) return "sem_ddd"
  if (digits.length < 10) return "curto"
  if (/^[1-9][1-9][2-5]\d{7}$/.test(digits)) return "fixo"
  return "invalido"
}

export const PHONE_MESSAGES: Record<PhoneProblem, string> = {
  sem_ddd: "Falta o DDD: coloque os 2 números da sua cidade antes, como (11) 91234-5678.",
  curto: "Faltam números. Escreva o DDD e o celular, como (11) 91234-5678.",
  fixo: "Esse parece um telefone fixo. Use o número do seu WhatsApp.",
  invalido: "Confira o número: o DDD e o celular, como (11) 91234-5678.",
}

/* Idade */

export function normalizeAge(input: unknown): number | null {
  const value = typeof input === "string" ? Number(input.trim()) : input
  if (typeof value !== "number" || !Number.isInteger(value)) return null
  if (value < MIN_AGE || value > MAX_AGE) return null
  return value
}

/* Senha: a mesma régua de 5 pontos do Comandas Digitais, com as dicas visíveis. */

export const PASSWORD_CHECKS = [
  { id: "length", label: "8 ou mais caracteres", test: (value: string) => value.length >= 8 },
  { id: "upper", label: "Letra maiúscula", test: (value: string) => /\p{Lu}/u.test(value) },
  { id: "lower", label: "Letra minúscula", test: (value: string) => /\p{Ll}/u.test(value) },
  { id: "number", label: "Número", test: (value: string) => /\d/.test(value) },
  { id: "symbol", label: "Símbolo (! @ # ?)", test: (value: string) => /[^\p{L}\d]/u.test(value) },
] as const

export const PASSWORD_LABELS = ["Muito fraca", "Muito fraca", "Fraca", "Média", "Forte", "Muito forte"] as const

/** Senha mínima aceita: 8 caracteres e 3 dos 5 pontos. */
export const MIN_PASSWORD_SCORE = 3

export function passwordStrength(password: string) {
  const checks = PASSWORD_CHECKS.map((check) => ({ id: check.id, label: check.label, ok: check.test(password) }))
  const score = checks.filter((check) => check.ok).length
  const longEnough = checks[0].ok
  return {
    score,
    label: PASSWORD_LABELS[score],
    checks,
    acceptable: longEnough && score >= MIN_PASSWORD_SCORE,
  }
}

/* E-mail: completa o provedor depois do @. */

export const EMAIL_DOMAINS = [
  "gmail.com",
  "hotmail.com",
  "outlook.com",
  "icloud.com",
  "yahoo.com.br",
  "live.com",
  "bol.com.br",
  "uol.com.br",
  "terra.com.br",
  "yahoo.com",
  "outlook.com.br",
  "msn.com",
] as const

/**
 * Sugestões de e-mail completo para o que já foi digitado. "maria" → maria@gmail.com…;
 * "maria@ho" → maria@hotmail.com. Vazio quando o provedor já está completo ou não é conhecido.
 */
export function emailSuggestions(value: string, limit = 4): string[] {
  const text = value.trim().toLowerCase()
  if (!text || /\s/.test(text)) return []
  const at = text.indexOf("@")
  const local = at === -1 ? text : text.slice(0, at)
  if (!local || text.indexOf("@", at + 1) !== -1) return []
  const typed = at === -1 ? "" : text.slice(at + 1)
  if ((EMAIL_DOMAINS as readonly string[]).includes(typed)) return []
  return EMAIL_DOMAINS.filter((domain) => domain.startsWith(typed))
    .slice(0, limit)
    .map((domain) => `${local}@${domain}`)
}

/** O que falta para completar o primeiro provedor (o texto cinza depois do cursor), só depois do @. */
export function emailCompletion(value: string): string {
  if (!value.includes("@")) return ""
  const [first] = emailSuggestions(value, 1)
  if (!first) return ""
  return first.slice(value.trim().length)
}

/* Cadastro completo: a mesma conferência no formulário e no servidor. */

export type SignUpField = "name" | "email" | "phone" | "age" | "password"

export const SIGN_UP_MESSAGES: Record<SignUpField, string> = {
  name: "Escreva seu nome e sobrenome.",
  email: "Esse e-mail não parece válido.",
  phone: "Escreva um celular com DDD, como (11) 91234-5678.",
  age: `Para criar uma conta, você precisa ter pelo menos ${MIN_AGE} anos.`,
  password: "Use uma senha mais forte: pelo menos 8 caracteres e 3 das dicas.",
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Confere um campo do cadastro. */
export function signUpFieldOk(field: SignUpField, value: unknown): boolean {
  switch (field) {
    case "name":
      return normalizeFullName(value) !== null
    case "email":
      return typeof value === "string" && EMAIL.test(value.trim())
    case "phone":
      return normalizePhone(value) !== null
    case "age":
      return normalizeAge(value) !== null
    case "password":
      return typeof value === "string" && passwordStrength(value).acceptable
  }
}

export const SIGN_UP_FIELDS: SignUpField[] = ["name", "email", "phone", "age", "password"]

/** Todos os campos com problema, na ordem do formulário. */
export function signUpProblems(body: Record<string, unknown>): SignUpField[] {
  return SIGN_UP_FIELDS.filter((field) => !signUpFieldOk(field, body[field]))
}

/** Primeiro campo com problema, na ordem do formulário, ou null se está tudo certo. */
export function signUpProblem(body: Record<string, unknown>): SignUpField | null {
  return signUpProblems(body)[0] ?? null
}
