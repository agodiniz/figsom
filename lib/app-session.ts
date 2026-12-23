import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto"

/**
 * Regras do login do app nativo, sem banco (o resto em lib/auth-app.ts). O app abre /entrar/app no navegador do
 * aparelho, a pessoa entra como sempre (com o BotID do site) e volta com um código que vale uma vez. Só o app que
 * começou troca o código por uma sessão: ele manda o verificador do desafio, como no PKCE. Assim, outro app que
 * registre `figurinhas://`, ou um link mandado por alguém, não entra na conta de ninguém.
 */
export const APP_CODE_MINUTES = 5
export const APP_CODE_PREFIX = "app-login:"

/** Prova de que a sessão nasceu no login do app. */
export const APP_PROOF_HEADER = "x-figsom-app"

/** SHA-256 em base64url: 43 caracteres. */
export function isAppChallenge(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value)
}

export function challengeOf(verifier: string) {
  return createHash("sha256").update(verifier).digest("base64url")
}

export function newAppCode() {
  return randomBytes(32).toString("base64url")
}

/** O banco guarda só o hash do código. */
export function appCodeIdentifier(code: string) {
  return APP_CODE_PREFIX + createHash("sha256").update(`figsom-app:${code}`).digest("hex")
}

export function appProof(sessionToken: string, secret: string) {
  return createHmac("sha256", secret).update(`figsom-app-session:${sessionToken}`).digest("base64url")
}

export function sameText(a: string, b: string) {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}
