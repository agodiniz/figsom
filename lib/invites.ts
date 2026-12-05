import { createHash, randomInt } from "node:crypto"
import { posthogVisitor, trackServer } from "@/lib/analytics-server"
import { displayName } from "@/lib/comments"
import { getSql } from "@/lib/db"
import { inviteExtraToday } from "@/lib/free-quota"

/**
 * Convite (sql/028_invites.sql). Cada conta tem um código; o link /convite/<código> guarda o código num cookie até a
 * pessoa criar a conta, e o cadastro liga a conta nova a quem convidou. O convite só vira quando a pessoa convidada
 * confirma o WhatsApp e faz a primeira figurinha: recebe pelo bot (bot/src/credits.ts) ou publica no site logada
 * (convertInvite, aqui). A recompensa é grátis a mais no dia, nunca crédito: crédito tiraria o selo, que é o motivo
 * de comprar. O bot lê os convites que valeram direto do banco, então o que o site marca já conta lá.
 */

export const INVITE_COOKIE = "figsom_convite"
export const INVITE_COOKIE_MAX_AGE = 30 * 24 * 60 * 60

/** Cookie do código de convite: só o servidor lê (o cadastro liga a conta nova a quem convidou). */
export function inviteCookieOptions(request: Request) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: new URL(request.url).protocol === "https:" || process.env.NODE_ENV === "production",
    path: "/",
    maxAge: INVITE_COOKIE_MAX_AGE,
  }
}

/**
 * convite_aberto: alguém abriu um convite. `origem` diz por onde: o link /convite/<código> ("link") ou o link de uma
 * figurinha compartilhada por quem tem conta ("figurinha"). Sem o id anônimo do PostHog, vai sem perfil de pessoa.
 */
export function trackInviteOpened(request: Request, inviterId: string, origem: "link" | "figurinha"): Promise<void> {
  const visitor = posthogVisitor(request)
  return trackServer("convite_aberto", visitor ?? `convite_${crypto.randomUUID()}`, {
    quem_convidou: inviterId,
    origem,
    ...(visitor ? {} : { $process_person_profile: false }),
  })
}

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

/** Quem convidou, pelo código, com o nome curto ("Tiago D."): o cadastro mostra de quem é o convite. */
export async function inviterNameByCode(code: string): Promise<string | null> {
  const sql = getSql()
  if (!sql || !isInviteCode(code)) return null
  const rows = await sql`SELECT name FROM "user" WHERE "inviteCode" = ${code}`
  if (!rows[0]) return null
  return displayName(typeof rows[0].name === "string" ? rows[0].name : null)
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

/** O celular com e sem o 9 depois do DDD. Cópia de phoneCandidates em bot/src/credits.ts. */
function phoneCandidates(digits: string): string[] {
  const out = new Set([digits])
  if (digits.startsWith("55")) {
    if (digits.length === 12) out.add(`${digits.slice(0, 4)}9${digits.slice(4)}`)
    if (digits.length === 13 && digits[4] === "9") out.add(`${digits.slice(0, 4)}${digits.slice(5)}`)
  }
  return [...out]
}

/**
 * Hash do WhatsApp que fez o convite valer: o mesmo número, com ou sem o 9, dá o mesmo hash. Precisa ser igual a
 * invitePhoneHash de bot/src/credits.ts (tests/invites.test.ts confere), senão o mesmo número faria valer um convite
 * pelo site e outro pelo bot.
 */
export function invitePhoneHash(phone: string): string {
  const canonical = phoneCandidates(phone).sort((a, b) => b.length - a.length)[0]!
  return createHash("sha256").update(`figsom-convite:${canonical}`).digest("hex")
}

/**
 * A conta publicou uma figurinha no site: se ela tem o WhatsApp confirmado, foi convidada e o convite ainda não
 * valeu, vale agora. Mesma regra de Wallet.convertInvite no bot (o mesmo número não faz valer dois convites).
 * Devolve quem convidou, só na vez em que valeu.
 */
export async function convertInvite(userId: string): Promise<string | null> {
  const sql = getSql()
  if (!sql) return null
  const users = await sql`
    SELECT u.phone FROM "user" u
    JOIN invites i ON i."inviteeId" = u.id AND i."convertedAt" IS NULL
    WHERE u.id = ${userId} AND u."phoneVerified" AND u.phone IS NOT NULL
  `
  const phone = users[0]?.phone
  if (typeof phone !== "string" || !phone) return null
  const hash = invitePhoneHash(phone)
  const rows = await sql`
    UPDATE invites SET "convertedAt" = NOW(), "phoneHash" = ${hash}
    WHERE "inviteeId" = ${userId} AND "convertedAt" IS NULL
      AND NOT EXISTS (SELECT 1 FROM invites WHERE "phoneHash" = ${hash})
    RETURNING "inviterId"
  `
  return (rows[0]?.inviterId as string | undefined) ?? null
}
