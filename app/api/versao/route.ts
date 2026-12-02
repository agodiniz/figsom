import { NextResponse } from "next/server"
import { io } from "next/cache"
import { BUILD_ID, CHANGELOG } from "@/lib/changelog"

/** Versão no ar e as novidades dela. O app aberto compara com a versão que está rodando. */
export async function GET() {
  await io()
  return NextResponse.json({ build: BUILD_ID, notes: CHANGELOG }, { headers: { "Cache-Control": "no-store" } })
}
