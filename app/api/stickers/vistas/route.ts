import { NextResponse } from "next/server"
import { io } from "next/cache"
import { getCurrentUser } from "@/lib/auth"
import { getSql } from "@/lib/db"
import { crossSite } from "@/lib/pack-api"
import { isUuid } from "@/lib/pack-rules"
import { safeErrorMessage } from "@/lib/sanitize"
import { limitRequest } from "@/lib/shared-rate-limit"

/** Visualizações por pedido: o navegador junta as de alguns segundos (lib/seen-stickers.ts). */
const MAX_VIEWS = 50

const noStore = { "Cache-Control": "no-store" }

/**
 * Guarda na conta as figurinhas vistas no feed, para o feed de qualquer aparelho dela mostrar primeiro as que
 * ela ainda não viu. Sem conta não guarda nada (o cookie do aparelho já cuida disso) e responde 204 do mesmo jeito.
 */
export async function POST(request: Request) {
  await io()
  const foreign = crossSite(request)
  if (foreign) return foreign
  const user = await getCurrentUser(request.headers)
  if (!user) return new NextResponse(null, { status: 204, headers: noStore })
  const limited = await limitRequest(request, "sticker-views", 120, 60 * 60 * 1000, { userId: user.id, memoryOnly: true })
  if (limited) return limited

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400, headers: noStore })
  }
  const list = (body as { views?: unknown })?.views
  if (!Array.isArray(list) || list.length === 0 || list.length > MAX_VIEWS) {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400, headers: noStore })
  }
  const views = new Map<string, boolean>()
  for (const item of list) {
    const { id, completed } = (item ?? {}) as { id?: unknown; completed?: unknown }
    if (typeof id !== "string" || !isUuid(id)) continue
    views.set(id, Boolean(completed) || (views.get(id) ?? false))
  }
  if (views.size === 0) return new NextResponse(null, { status: 204, headers: noStore })

  const sql = getSql()
  if (!sql) return new NextResponse(null, { status: 204, headers: noStore })
  try {
    // Só figurinhas públicas que existem: id inventado não entra (e não quebra a chave estrangeira).
    await sql`
      INSERT INTO sticker_views ("userId", "stickerId", completed)
      SELECT ${user.id}, s.id, v.completed
      FROM unnest(${[...views.keys()]}::text[], ${[...views.values()]}::boolean[]) AS v(id, completed)
      JOIN stickers s ON s.id = v.id AND NOT s."isPrivate" AND s."hiddenAt" IS NULL
      ON CONFLICT ("userId", "stickerId") DO UPDATE
        SET "seenAt" = now(), completed = sticker_views.completed OR excluded.completed
    `
    // De vez em quando, esquece o que passou de 180 dias.
    if (Math.random() < 0.05) {
      await sql`DELETE FROM sticker_views WHERE "userId" = ${user.id} AND "seenAt" < now() - interval '180 days'`
    }
    return new NextResponse(null, { status: 204, headers: noStore })
  } catch (error) {
    console.error("sticker views failed", safeErrorMessage(error))
    return NextResponse.json({ error: "Não deu para guardar." }, { status: 500, headers: noStore })
  }
}
