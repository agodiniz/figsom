import { randomInt } from "node:crypto"
import { getSql } from "@/lib/db"
import { inviteExtraToday } from "@/lib/free-quota"

/**
 * Convite (sql/028_invites.sql). Cada conta tem um código; o link /convite/<código> guarda o código num cookie até a
 * pessoa criar a conta, e o cadastro liga a conta nova a quem convidou. O convite só vira quando a pessoa convidada
 * confirma o WhatsApp e recebe a primeira figurinha (o bot marca, em bot/src/credits.ts). A recompensa é grátis a
 * mais no dia, nunca crédito: crédito tiraria o selo, que é o motivo de comprar.
 */

export const INVITE_COOKIE = "figsom_convite"
export const INVITE_COOKIE_MAX_AGE = 30 * 24 * 60 * 60

/** Sem 0/O, 1/I/L: o código pode ser lido e digitado. */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
const CODE_LENGTH = 8

export function isInviteCode(value: unknown): value is string {
  return typeof value === "string" && new RegExp(`^[${ALPHABET}]{${CODE_LENGTH}}$`).test(value)
}

export function newInviteCode() {
  return Array.from({ length: CODE_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")
}

/** Código da conta; cria na primeira vez. */
export async function ensureInviteCode(userId: string): Promise<string | null> {
  const sql = getSql()
  if (!sql) return null
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const rows = await sql`
        UPDATE "user" SET "inviteCode" = COALESCE("inviteCode", ${newInviteCode()})
        WHERE id = ${userId}
        RETURNING "inviteCode"
      `
      return (rows[0]?.inviteCode as string | undefined) ?? null
    } catch (error) {
      // Código repetido (índice único): tenta outro.
      if (!/duplicate key|unique/i.test(error instanceof Error ? error.message : "")) throw error
    }
  }
  return null
}

/** Quem é o dono do código, para o link de convite. */
export async function inviterByCode(code: string): Promise<string | null> {
  const sql = getSql()
  if (!sql || !isInviteCode(code)) return null
  const rows = await sql`SELECT id FROM "user" WHERE "inviteCode" = ${code}`
  return (rows[0]?.id as string | undefined) ?? null
}

/** Liga a conta recém-criada a quem convidou. Ignora código de ninguém ou da própria conta. */
export async function recordInvite(inviteeId: string, code: string) {
  const sql = getSql()
  if (!sql || !isInviteCode(code)) return null
  const rows = await sql`
    INSERT INTO invites ("inviteeId", "inviterId")
    SELECT ${inviteeId}, id FROM "user" WHERE "inviteCode" = ${code} AND id <> ${inviteeId}
    ON CONFLICT ("inviteeId") DO NOTHING
    RETURNING "inviterId"
  `
  return (rows[0]?.inviterId as string | undefined) ?? null
}

export type InviteStats = {
  code: string
  /** Contas criadas pelo link que ainda não confirmaram o WhatsApp e receberam figurinha. */
  pending: number
  /** Convites que viraram, desde sempre. */
  converted: number
  /** Grátis a mais hoje pelos convites que viraram hoje. */
  extraToday: number
}

export async function inviteStats(userId: string): Promise<InviteStats | null> {
  const sql = getSql()
  if (!sql) return null
  const code = await ensureInviteCode(userId)
  if (!code) return null
  const rows = await sql`
    SELECT
      count(*) FILTER (WHERE "convertedAt" IS NULL)::int AS pending,
      count(*) FILTER (WHERE "convertedAt" IS NOT NULL)::int AS converted,
      count(*) FILTER (
        WHERE "convertedAt" >= date_trunc('day', NOW() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo'
      )::int AS today
    FROM invites WHERE "inviterId" = ${userId}
  `
  const row = rows[0] ?? {}
  return {
    code,
    pending: Number(row.pending ?? 0),
    converted: Number(row.converted ?? 0),
    extraToday: inviteExtraToday(Number(row.today ?? 0)),
  }
}
