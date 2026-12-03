"use client"

import { inferAdditionalFields } from "better-auth/client/plugins"
import { createAuthClient } from "better-auth/react"
import { USER_FIELDS } from "@/lib/signup-rules"

export const authClient = createAuthClient({
  plugins: [inferAdditionalFields({ user: USER_FIELDS })],
})

/** Mensagens do Better Auth em português, pelo código do erro. */
const AUTH_ERRORS: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "E-mail ou senha incorretos.",
  USER_ALREADY_EXISTS: "Já existe uma conta com esse e-mail. Entre com sua senha.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Já existe uma conta com esse e-mail. Entre com sua senha.",
  PASSWORD_TOO_SHORT: "A senha precisa ter pelo menos 8 caracteres.",
  PASSWORD_TOO_LONG: "A senha é longa demais.",
  INVALID_EMAIL: "Esse e-mail não parece válido.",
  EMAIL_NOT_VERIFIED: "Confirme seu e-mail para entrar. Mandamos o link de novo: confira a caixa de entrada e o spam.",
  INVALID_TOKEN: "Esse link expirou ou já foi usado. Peça outro.",
  VERIFICATION_FAILED: "Não deu para confirmar que é você. Recarrega a página e tenta de novo.",
}

export function authErrorMessage(error: { code?: string; status?: number; message?: string } | null | undefined) {
  if (!error) return "Não deu certo. Tenta de novo."
  if (typeof navigator !== "undefined" && !navigator.onLine) return "Você está sem internet."
  if (error.code && AUTH_ERRORS[error.code]) return AUTH_ERRORS[error.code]
  // Conferências do cadastro (lib/signup-rules.ts) já chegam com a mensagem em português.
  if (error.code?.startsWith("INVALID_") && error.message) return error.message
  if (error.status === 429) return "Muitas tentativas. Espera um minuto e tenta de novo."
  if (error.status === 503) return "O login ainda não está configurado neste site."
  return "Não deu certo. Tenta de novo."
}
