import { NextResponse } from "next/server"
import { getSql } from "@/lib/db"
import { safeErrorMessage } from "@/lib/sanitize"
import { limitRequest } from "@/lib/shared-rate-limit"
import { isBotRef } from "@/lib/whatsapp-bot"

/** Ids do posthog-js: UUID, ou o id da conta depois do identify. Nada de texto livre. */
const DISTINCT_ID = /^[A-Za-z0-9_-]{8,100}$/

/**
 * POST { ref, distinctId }: guarda o id anônimo do PostHog do navegador que tocou em "Receber no WhatsApp", com o
 * código que foi na mensagem pronta (lib/bot-ref.ts). O bot lê pelo código e manda os eventos de quem não tem conta
 * com esse id. Chega por sendBeacon, então a resposta não importa para quem chamou. Um código já gravado não muda:
 * quem adivinhasse um código não conseguiria trocar a pessoa.
 */
export async function POST(request: Request) {
  const limited = await limitRequest(request, "bot-ref", 30, 10 * 60 * 1000)
  if (limited) return limited
  let body: { ref?: unknown; distinctId?: unknown }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 })
  }
  const { ref, distinctId } = body
  if (!isBotRef(ref) || typeof distinctId !== "string" || !DISTINCT_ID.test(distinctId)) {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 })
  }
  const sql = getSql()
  if (!sql) return new NextResponse(null, { status: 204 })
  try {
    await sql`INSERT INTO bot_refs (ref, "distinctId") VALUES (${ref}, ${distinctId}) ON CONFLICT (ref) DO NOTHING`
    if (Math.random() < 0.05) {
      void sql`DELETE FROM bot_refs WHERE at < NOW() - INTERVAL '1 day'`.catch(() => undefined)
    }
  } catch (error) {
    // Sem a linha, os eventos do bot só ficam no id do número, como antes.
    console.error("bot ref failed", safeErrorMessage(error))
  }
  return new NextResponse(null, { status: 204 })
}
