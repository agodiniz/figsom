import { NextResponse } from "next/server"
import { io } from "next/cache"
import { botHealth } from "@/lib/bot-health"

/**
 * GET: se o bot do WhatsApp está entregando e por qual número abrir a conversa (o principal, ou o reserva quando o
 * principal cai). A resposta vale 30 segundos na borda, para não consultar o banco por visita.
 */
export async function GET() {
  await io()
  const { online, number } = await botHealth()
  return NextResponse.json(
    { online, number },
    { headers: { "Cache-Control": online === null ? "no-store" : "public, max-age=0, s-maxage=30" } },
  )
}
