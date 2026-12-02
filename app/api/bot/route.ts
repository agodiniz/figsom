import { NextResponse } from "next/server"
import { io } from "next/cache"
import { botOnline } from "@/lib/bot-health"

/** GET: se o bot do WhatsApp está entregando. A resposta vale 30 segundos na borda, para não consultar o banco por visita. */
export async function GET() {
  await io()
  const online = await botOnline()
  return NextResponse.json(
    { online },
    { headers: { "Cache-Control": online === null ? "no-store" : "public, max-age=0, s-maxage=30" } },
  )
}
