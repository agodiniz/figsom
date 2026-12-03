import { createHash, randomInt } from "node:crypto"
import { getSql } from "@/lib/db"
import { PackError } from "@/lib/packs"
import { activeBotNumber } from "@/lib/bot-health"
import { PHONE_CODE_PREFIX, phoneConfirmText } from "@/lib/phone-code"

/**
 * Confirmação do celular pelo próprio WhatsApp. O site gera um código de uso único; a pessoa manda ao bot
 * pelo WhatsApp do número da conta, e o bot marca "phoneVerified" (bot/src/credits.ts). Só número confirmado
 * usa créditos e grátis da conta no bot: cadastrar o número de outra pessoa não dá acesso a nada.
 */

/** Sem 0/O, 1/I/L: fácil de ler se alguém digitar à mão. 31 símbolos, 10 caracteres ≈ 49 bits. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
const CODE_LENGTH = 10
export const PHONE_CODE_MINUTES = 30

export function newPhoneCode() {
  let code = ""
  for (let i = 0; i < CODE_LENGTH; i++) code += ALPHABET[randomInt(ALPHABET.length)]
  return code
}

/** O banco guarda só o hash. O bot calcula o mesmo (bot/src/credits.ts). */
export function hashPhoneCode(code: string) {
  return createHash("sha256").update(code.toUpperCase()).digest("hex")
}

function db() {
  const sql = getSql()
  if (!sql) throw new PackError("O banco ainda não está configurado.", 503)
  return sql
}

export type PhoneStatus = { phone: string | null; verified: boolean }

export async function phoneStatus(userId: string): Promise<PhoneStatus> {
  const rows = await db()`SELECT phone, "phoneVerified" FROM "user" WHERE id = ${userId}`
  const row = rows[0] as { phone: string | null; phoneVerified: boolean } | undefined
  return { phone: row?.phone ?? null, verified: row?.phoneVerified === true }
}

/** Gera (ou troca) o código pendente da conta e devolve o link do WhatsApp com a mensagem pronta. */
export async function startPhoneConfirmation(userId: string) {
  const number = await activeBotNumber()
  if (!number) throw new PackError("O WhatsApp do bot ainda não está configurado.", 503)
  const code = newPhoneCode()
  const expiresAt = new Date(Date.now() + PHONE_CODE_MINUTES * 60_000)
  await db()`
    INSERT INTO phone_confirmations ("userId", "codeHash", "expiresAt")
    VALUES (${userId}, ${hashPhoneCode(code)}, ${expiresAt.toISOString()})
    ON CONFLICT ("userId") DO UPDATE SET "codeHash" = EXCLUDED."codeHash", "expiresAt" = EXCLUDED."expiresAt"
  `
  const text = phoneConfirmText(code)
  return {
    code: `${PHONE_CODE_PREFIX}${code}`,
    text,
    href: `https://wa.me/${number}?text=${encodeURIComponent(text)}`,
    expiresAt: expiresAt.toISOString(),
  }
}
