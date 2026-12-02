import { getSql } from "@/lib/db"
import { safeErrorMessage } from "@/lib/sanitize"

/** O bot dá sinal a cada minuto; três perdidos seguidos contam como fora do ar. */
export const BOT_STALE_SECONDS = 180

/** Se o bot está entregando. null quando não deu para saber (banco fora): aí o site não acusa o bot. */
export async function botOnline(): Promise<boolean | null> {
  const sql = getSql()
  if (!sql) return null
  try {
    const rows = await sql`
      SELECT "seenAt" > NOW() - make_interval(secs => ${BOT_STALE_SECONDS}) AS online FROM bot_status WHERE id = 1
    `
    return rows[0]?.online === true
  } catch (error) {
    // Sem a tabela (sql/013_bot_status.sql não aplicado), nenhum bot deu sinal ainda.
    if ((error as { code?: string }).code === "42P01") return false
    console.error("bot status failed", safeErrorMessage(error))
    return null
  }
}
