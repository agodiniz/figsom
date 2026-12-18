import { createHash } from "node:crypto"
import { trackServer } from "@/lib/analytics-server"
import { appConfig } from "@/lib/app-config"
import { getSql } from "@/lib/db"
import { safeErrorMessage } from "@/lib/sanitize"

/**
 * Link de um toque do bot (sql/029_whatsapp_links.sql). O bot manda /whatsapp/<token> no chat de quem pediu; o token
 * guarda o celular desse WhatsApp. Quem abre o link prova que recebeu a mensagem, então o número pode ser confirmado
 * na conta sem o código separado. Só confirma se o celular da conta for o do link: um link aberto por outra pessoa
 * (ou empurrado de outro site) não troca o número de ninguém.
 */

export const WHATSAPP_LINK_COOKIE = "figsom_whatsapp"
export const WHATSAPP_LINK_MINUTES = 30

/** 16 bytes em base64url, como o bot gera (bot/src/credits.ts). */
export function isLinkToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{22}$/.test(value)
}

/** O banco guarda só o hash. Mesmo cálculo do bot. */
export function hashLinkToken(token: string) {
  return createHash("sha256").update(`figsom-whatsapp:${token}`).digest("hex")
}

/** Celular do link, se ele ainda vale (não venceu nem foi usado). */
export async function linkPhone(token: string): Promise<string | null> {
  const sql = getSql()
  if (!sql || !isLinkToken(token)) return null
  const rows = await sql`
    SELECT phone FROM whatsapp_links
    WHERE "tokenHash" = ${hashLinkToken(token)} AND "usedAt" IS NULL AND "expiresAt" > NOW()
  `
  return (rows[0]?.phone as string | undefined) ?? null
}

/**
 * Confirma o WhatsApp do link na conta, se o celular da conta for o do link. Outra conta que tinha esse número
 * confirmado perde, como na confirmação pelo código: quem recebeu a mensagem no WhatsApp é o dono do número.
 * Devolve true só quando confirmou agora.
 */
export async function confirmWithLink(userId: string, token: string): Promise<boolean> {
  const sql = getSql()
  if (!sql || !isLinkToken(token)) return false
  const hash = hashLinkToken(token)
  const [, confirmed] = await sql.transaction([
    sql`
      UPDATE "user" SET "phoneVerified" = FALSE, "updatedAt" = NOW()
      WHERE "phoneVerified" AND id <> ${userId}
        AND phone = (
          SELECT l.phone FROM whatsapp_links l JOIN "user" u ON u.phone = l.phone
          WHERE l."tokenHash" = ${hash} AND l."usedAt" IS NULL AND l."expiresAt" > NOW() AND u.id = ${userId}
        )
    `,
    sql`
      UPDATE "user" SET "phoneVerified" = TRUE, "updatedAt" = NOW()
      WHERE id = ${userId}
        AND phone = (
          SELECT phone FROM whatsapp_links
          WHERE "tokenHash" = ${hash} AND "usedAt" IS NULL AND "expiresAt" > NOW()
        )
      RETURNING id
    `,
    sql`
      UPDATE whatsapp_links SET "usedAt" = NOW(), "usedBy" = ${userId}
      WHERE "tokenHash" = ${hash} AND "usedAt" IS NULL
        AND EXISTS (SELECT 1 FROM "user" u WHERE u.id = ${userId} AND u."phoneVerified" AND u.phone = whatsapp_links.phone)
    `,
    // O código pendente da Carteira perde o sentido depois de confirmar pelo link.
    sql`
      DELETE FROM phone_confirmations
      WHERE "userId" = ${userId}
        AND EXISTS (SELECT 1 FROM whatsapp_links WHERE "tokenHash" = ${hash} AND "usedBy" = ${userId})
    `,
  ])
  if ((confirmed as unknown[]).length === 0) return false
  await rewardInvite(userId)
  return true
}

/** O convite vale na confirmação do número. Falha aqui nunca desfaz a confirmação. */
export async function rewardInvite(userId: string) {
  const sql = getSql()
  if (!sql) return
  try {
    const { convite } = await appConfig()
    const rows = await sql`SELECT figsom_phone_confirmed(${userId}, ${convite.creditos}, ${convite.teto}) AS "inviterId"`
    const inviterId = rows[0]?.inviterId as string | null | undefined
    if (inviterId) await trackServer("convite_convertido", userId, { quem_convidou: inviterId, creditos_ganhos: convite.creditos })
  } catch (error) {
    console.error("invite reward failed", safeErrorMessage(error))
  }
}
