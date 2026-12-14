import { createHash } from "node:crypto"
import type { getSql } from "@/lib/db"
import { sendProfileInviteEmail } from "@/lib/email"
import { safeErrorMessage } from "@/lib/sanitize"

/**
 * Convite único para ativar o perfil (lib/email.ts, profileInviteEmail): vai para quem tem e-mail confirmado e ainda
 * não tem perfil. Cada envio fica em bot_notices (BUCKET, hash do id da conta), então rodar de novo manda só para
 * quem faltou. Usado por scripts/convite-perfil-email.ts. O envio de dezembro/2026 saiu por uma rota temporária na
 * Vercel (onde estão as credenciais do Gmail), já removida; veja o histórico do git (commit 15620df).
 */
export const PROFILE_INVITE_BUCKET = "email:convite-perfil-2026-12"
/** Uma mensagem a cada 2 segundos: o Gmail desconfia de rajada. */
export const PROFILE_INVITE_PAUSE_MS = 2000

type Sql = NonNullable<ReturnType<typeof getSql>>
export type InviteRow = { id: string; name: string; email: string }

const hashId = (id: string) => createHash("sha256").update(id).digest("hex")
export const maskEmail = (email: string) => email.replace(/^(.).*?(.)?@/, (_, a, b = "") => `${a}***${b}@`)

export async function pendingProfileInvites(sql: Sql) {
  return (await sql`
    SELECT u.id, u.name, u.email
    FROM "user" u
    WHERE u."emailVerified"
      AND NOT EXISTS (SELECT 1 FROM profiles p WHERE p."userId" = u.id)
      -- Contas de teste: o e-mail voltaria e pesa contra o remetente.
      AND u.email !~* '@(example|test)\.[a-z.]+$'
      AND u.email NOT LIKE '%@whatsapp.invalid'
      AND NOT EXISTS (
        SELECT 1 FROM bot_notices n
        WHERE n.bucket = ${PROFILE_INVITE_BUCKET} AND n."keyHash" = encode(sha256(convert_to(u.id, 'UTF8')), 'hex')
      )
    ORDER BY u."createdAt"
  `) as InviteRow[]
}

/** Manda para até `limit` contas pendentes, com pausa entre uma e outra. Devolve o resultado de cada uma, mascarado. */
export async function sendProfileInvites(sql: Sql, siteUrl: string, limit: number) {
  const users = (await pendingProfileInvites(sql)).slice(0, limit)
  const results: { email: string; ok: boolean; error?: string }[] = []
  for (const [index, user] of users.entries()) {
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, PROFILE_INVITE_PAUSE_MS))
    try {
      await sendProfileInviteEmail(user, { siteUrl })
      await sql`
        INSERT INTO bot_notices (bucket, "keyHash") VALUES (${PROFILE_INVITE_BUCKET}, ${hashId(user.id)})
        ON CONFLICT DO NOTHING
      `
      results.push({ email: maskEmail(user.email), ok: true })
    } catch (error) {
      results.push({ email: maskEmail(user.email), ok: false, error: safeErrorMessage(error) })
    }
  }
  return results
}
