import { createHash, randomBytes } from "node:crypto"
import { getSql } from "@/lib/db"
import { activeBotNumber } from "@/lib/bot-health"
import { PackError } from "@/lib/packs"
import { hashPhoneCode, newPhoneCode, PHONE_CODE_MINUTES } from "@/lib/phone-confirmation"
import { LOGIN_CODE_PREFIX, loginText, type LoginRequestState } from "@/lib/whatsapp-entry"
import { hashLinkToken, isLinkToken } from "@/lib/whatsapp-link"

/**
 * Entrada pelo WhatsApp (sql/041_cadastro_whatsapp.sql). O site cria o pedido e mostra o código; o bot confere que
 * quem mandou é o número digitado e responde com o link de um toque; o POST do link (lib/auth-whatsapp.ts) abre a
 * sessão. A aba que ficou esperando nunca ganha sessão só porque o bot respondeu: senão, quem gerasse um código e
 * convencesse outra pessoa a enviá-lo entraria na conta dela.
 */

function db() {
  const sql = getSql()
  if (!sql) throw new PackError("O banco ainda não está configurado.", 503)
  return sql
}

/** Segredo devolvido a quem publica sem conta. */
export function newStickerClaim() {
  return randomBytes(18).toString("base64url")
}

export function hashStickerClaim(claim: string) {
  return createHash("sha256").update(`figsom-figurinha:${claim}`).digest("hex")
}

export async function createLoginRequest(input: {
  phone: string
  returnPath: string | null
  stickerId: string | null
  claim: string | null
  inviteCode: string | null
  anonId: string | null
}) {
  const number = await activeBotNumber()
  if (!number) throw new PackError("O WhatsApp do bot ainda não está configurado.", 503)
  const sql = db()
  const code = newPhoneCode()
  const expiresAt = new Date(Date.now() + PHONE_CODE_MINUTES * 60_000)
  let stickerId: string | null = null
  if (input.stickerId && input.claim) {
    // Só guarda a figurinha de quem prova que publicou: sem isso, qualquer um assumiria uma figurinha sem dono.
    const rows = await sql`
      SELECT id FROM stickers
      WHERE id = ${input.stickerId} AND "userId" IS NULL AND "claimHash" = ${hashStickerClaim(input.claim)}
    `
    stickerId = (rows[0]?.id as string | undefined) ?? null
  }
  await sql.transaction([
    sql`DELETE FROM login_requests WHERE "expiresAt" < NOW() - INTERVAL '1 day'`,
    sql`
      INSERT INTO login_requests ("codeHash", phone, "stickerId", "returnPath", "inviteCode", "anonId", "expiresAt")
      VALUES (${hashPhoneCode(code)}, ${input.phone}, ${stickerId}, ${input.returnPath}, ${input.inviteCode},
              ${input.anonId}, ${expiresAt.toISOString()})
    `,
  ])
  const text = loginText(code)
  return {
    code: `${LOGIN_CODE_PREFIX}${code}`,
    text,
    href: `https://wa.me/${number}?text=${encodeURIComponent(text)}`,
    expiresAt: expiresAt.toISOString(),
  }
}

export async function loginRequestState(code: string): Promise<LoginRequestState> {
  const raw = code.startsWith(LOGIN_CODE_PREFIX) ? code.slice(LOGIN_CODE_PREFIX.length) : code
  const rows = await db()`
    SELECT "botState", "usedAt" IS NOT NULL AS used, "expiresAt" > NOW() AS alive
    FROM login_requests WHERE "codeHash" = ${hashPhoneCode(raw)}
  `
  const row = rows[0] as { botState: string | null; used: boolean; alive: boolean } | undefined
  if (row?.used) return "usado"
  if (!row || !row.alive) return "expirado"
  return row.botState === "enviado" || row.botState === "numero_diferente" ? row.botState : "aguardando"
}

/** O que a página do link mostra antes do toque. Não consome o link. */
export type LinkEntry = { phone: string; hasAccount: boolean; fromSite: boolean; returnPath: string | null }

export async function linkEntry(token: string): Promise<LinkEntry | null> {
  if (!isLinkToken(token)) return null
  const rows = await db()`
    SELECT l.phone, r."codeHash" IS NOT NULL AS "fromSite", r."returnPath",
           EXISTS (SELECT 1 FROM "user" u WHERE u."phoneVerified" AND u.phone = l.phone) AS "hasAccount"
    FROM whatsapp_links l
    LEFT JOIN login_requests r ON r."codeHash" = l."loginRequest"
    WHERE l."tokenHash" = ${hashLinkToken(token)} AND l."usedAt" IS NULL AND l."expiresAt" > NOW()
  `
  return (rows[0] as LinkEntry | undefined) ?? null
}

/** Outra conta (que não `userId`) já confirmou o número deste link. */
export async function linkBelongsToAnother(token: string, userId: string): Promise<boolean> {
  if (!isLinkToken(token)) return false
  const rows = await db()`
    SELECT 1 FROM whatsapp_links l JOIN "user" u ON u.phone = l.phone AND u."phoneVerified"
    WHERE l."tokenHash" = ${hashLinkToken(token)} AND l."usedAt" IS NULL AND l."expiresAt" > NOW() AND u.id <> ${userId}
  `
  return rows.length > 0
}
