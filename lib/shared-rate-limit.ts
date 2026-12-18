import { NextResponse } from "next/server"
import { getSql } from "@/lib/db"
import { clientKey, rateLimit } from "@/lib/rate-limit"
import { safeErrorMessage } from "@/lib/sanitize"

/**
 * Limite de pedidos que vale para todas as instâncias da Vercel: cada função tem a própria memória, então o
 * limite em memória (lib/rate-limit.ts) sozinho deixa passar muito mais do que o combinado.
 * A memória continua como primeira barreira (barata) e como reserva quando o banco falha ou não existe.
 * Janela fixa no Postgres (sql/015_rate_limits.sql).
 */
export async function sharedRateLimit(key: string, limit: number, windowMs: number) {
  const local = rateLimit(key, limit, windowMs)
  if (!local.ok) return local
  const sql = getSql()
  if (!sql) return local
  try {
    const rows = (await sql`
      INSERT INTO rate_limits (key, "windowStart", count)
      VALUES (${key}, to_timestamp(floor(extract(epoch FROM NOW()) * 1000 / ${windowMs}) * ${windowMs} / 1000.0), 1)
      ON CONFLICT (key, "windowStart") DO UPDATE SET count = rate_limits.count + 1
      RETURNING count, ceil(extract(epoch FROM ("windowStart" + make_interval(secs => ${windowMs / 1000}) - NOW())))::int AS "retryAfter"
    `) as { count: number; retryAfter: number }[]
    if (Math.random() < 0.01) {
      void sql`DELETE FROM rate_limits WHERE "windowStart" < NOW() - INTERVAL '1 day'`.catch(() => undefined)
    }
    const row = rows[0]
    if (row && row.count > limit) return { ok: false, retryAfter: Math.max(1, Number(row.retryAfter) || 1) }
    return { ok: true, retryAfter: 0 }
  } catch (error) {
    console.error("shared rate limit failed", safeErrorMessage(error))
    return local
  }
}

/**
 * Atalho para rotas: limita por IP (e por conta, quando `userId` vem) e devolve a resposta 429 pronta,
 * ou null quando o pedido pode seguir.
 */
export async function limitRequest(
  request: Request,
  bucket: string,
  limit: number,
  windowMs: number,
  options: { userId?: string; message?: string; memoryOnly?: boolean } = {},
): Promise<NextResponse | null> {
  const key = options.userId ? `${bucket}:user:${options.userId}` : clientKey(request, bucket)
  // memoryOnly: telemetria que o feed manda o tempo todo (vistas, sinais). Passar um pouco do limite só soma contador
  // a mais, e gravar no banco a cada pedido mantinha o Neon acordado. Dinheiro, login e conteúdo continuam no banco.
  const result = options.memoryOnly ? rateLimit(key, limit, windowMs) : await sharedRateLimit(key, limit, windowMs)
  if (result.ok) return null
  return NextResponse.json(
    { error: options.message ?? "Calma aí. Espera um pouco e tenta de novo." },
    { status: 429, headers: { "Retry-After": String(result.retryAfter), "Cache-Control": "no-store" } },
  )
}
