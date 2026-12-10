import { createHash } from "node:crypto"
import { NextResponse } from "next/server"
import { io } from "next/cache"
import { getSql } from "@/lib/db"
import { emailConfigured } from "@/lib/email"
import { pendingProfileInvites, sendProfileInvites } from "@/lib/profile-invite"

export const maxDuration = 60

const noStore = { "Cache-Control": "no-store" }
/** Por chamada: cada e-mail leva uns 4 s (2 s de pausa + o Gmail), então 8 cabem com folga nos 60 s. Chame de novo até `pending` chegar a zero. */
const BATCH = 8
const SITE = "https://figurinhascomaudio.vercel.app"

/** Chave de uso único: o hash dela fica em bot_notices (bucket ADMIN_BUCKET), gravado na mão por quem cuida do site. */
const ADMIN_BUCKET = "admin:convite-perfil"

async function authorized(request: Request, sql: NonNullable<ReturnType<typeof getSql>>) {
  const given = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim()
  if (!given || !/^[0-9a-f]{64}$/.test(given)) return false
  const hash = createHash("sha256").update(given).digest("hex")
  const rows = (await sql`SELECT 1 FROM bot_notices WHERE bucket = ${ADMIN_BUCKET} AND "keyHash" = ${hash}`) as unknown[]
  return rows.length > 0
}

/**
 * Dispara o convite para ativar o perfil (lib/profile-invite.ts) daqui da Vercel, onde estão as credenciais do Gmail.
 * Só com `Authorization: Bearer <chave>` cujo hash esteja em bot_notices. GET mostra quantos faltam; POST manda o
 * próximo lote. Sem chave válida, responde 404 como se a rota não existisse. Apague a chave do banco ao terminar.
 */
export async function GET(request: Request) {
  await io()
  const sql = getSql()
  if (!sql || !(await authorized(request, sql))) {
    return NextResponse.json({ error: "Não encontrado." }, { status: 404, headers: noStore })
  }
  const pending = await pendingProfileInvites(sql)
  return NextResponse.json({ pending: pending.length, emailConfigured: emailConfigured() }, { headers: noStore })
}

export async function POST(request: Request) {
  await io()
  const sql = getSql()
  if (!sql || !(await authorized(request, sql))) {
    return NextResponse.json({ error: "Não encontrado." }, { status: 404, headers: noStore })
  }
  if (!emailConfigured()) return NextResponse.json({ error: "Envio de e-mail não configurado." }, { status: 503, headers: noStore })
  const results = await sendProfileInvites(sql, SITE, BATCH)
  const pending = (await pendingProfileInvites(sql)).length
  return NextResponse.json(
    { sent: results.filter((result) => result.ok).length, failed: results.filter((result) => !result.ok), pending },
    { headers: noStore },
  )
}
