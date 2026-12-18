import { NextResponse } from "next/server"
import { io } from "next/cache"
import { getCurrentUser } from "@/lib/auth"
import { getSql } from "@/lib/db"
import { parseSignals } from "@/lib/feed-ranking"
import { crossSite } from "@/lib/pack-api"
import { safeErrorMessage } from "@/lib/sanitize"
import { limitRequest } from "@/lib/shared-rate-limit"

const noStore = { "Cache-Control": "no-store" }

/**
 * Soma o que aconteceu com as figurinhas no feed hoje (apareceu, tocou, ouviu até o fim, passou direto), para a nota
 * do algoritmo (lib/ranking.ts). Vale sem conta. A figurinha da própria conta não conta para ela mesma. Com conta,
 * ouvir até o fim e pular também ficam no gosto dela (sticker_views).
 */
export async function POST(request: Request) {
  await io()
  const foreign = crossSite(request)
  if (foreign) return foreign
  const limited = await limitRequest(request, "sticker-signals", 60, 60 * 1000, { memoryOnly: true })
  if (limited) return limited

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400, headers: noStore })
  }
  const counts = parseSignals(body)
  if (!counts) return NextResponse.json({ error: "Pedido inválido." }, { status: 400, headers: noStore })
  if (counts.size === 0) return new NextResponse(null, { status: 204, headers: noStore })

  const sql = getSql()
  if (!sql) return new NextResponse(null, { status: 204, headers: noStore })
  const user = await getCurrentUser(request.headers)
  const ids = [...counts.keys()]
  const rows = [...counts.values()]
  try {
    await sql`
      INSERT INTO sticker_signals_daily ("stickerId", impressions, plays, completes, skips)
      SELECT s.id, v.impressions, v.plays, v.completes, v.skips
      FROM unnest(
        ${ids}::text[],
        ${rows.map((row) => row.impressions)}::int[],
        ${rows.map((row) => row.plays)}::int[],
        ${rows.map((row) => row.completes)}::int[],
        ${rows.map((row) => row.skips)}::int[]
      ) AS v(id, impressions, plays, completes, skips)
      JOIN stickers s ON s.id = v.id AND NOT s."isPrivate" AND s."hiddenAt" IS NULL
        AND s."userId" IS DISTINCT FROM ${user?.id ?? null}::text
      ON CONFLICT ("stickerId", day) DO UPDATE SET
        impressions = sticker_signals_daily.impressions + excluded.impressions,
        plays = sticker_signals_daily.plays + excluded.plays,
        completes = sticker_signals_daily.completes + excluded.completes,
        skips = sticker_signals_daily.skips + excluded.skips
    `
    // Com conta: o que ela ouviu até o fim ou pulou entra no gosto dela (sticker_views). Ouvir até o fim desfaz o pulo.
    const personal = ids.filter((id) => (counts.get(id)?.completes ?? 0) > 0 || (counts.get(id)?.skips ?? 0) > 0)
    if (user && personal.length > 0) {
      await sql`
        INSERT INTO sticker_views ("userId", "stickerId", completed, skipped)
        SELECT ${user.id}, s.id, v.completed, v.skipped AND NOT v.completed
        FROM unnest(
          ${personal}::text[],
          ${personal.map((id) => (counts.get(id)?.completes ?? 0) > 0)}::boolean[],
          ${personal.map((id) => (counts.get(id)?.skips ?? 0) > 0)}::boolean[]
        ) AS v(id, completed, skipped)
        JOIN stickers s ON s.id = v.id AND NOT s."isPrivate" AND s."hiddenAt" IS NULL
        ON CONFLICT ("userId", "stickerId") DO UPDATE SET
          "seenAt" = now(),
          completed = sticker_views.completed OR excluded.completed,
          skipped = (sticker_views.skipped OR excluded.skipped) AND NOT (sticker_views.completed OR excluded.completed)
      `
    }
    return new NextResponse(null, { status: 204, headers: noStore })
  } catch (error) {
    console.error("sticker signals failed", safeErrorMessage(error))
    return NextResponse.json({ error: "Não deu para guardar." }, { status: 500, headers: noStore })
  }
}
