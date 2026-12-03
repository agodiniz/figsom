import { getSql } from "@/lib/db"
import { safeErrorMessage } from "@/lib/sanitize"
import { botNumber, normalizeBotNumber } from "@/lib/whatsapp-bot"

/** O bot dá sinal a cada minuto; três perdidos seguidos contam como fora do ar. */
export const BOT_STALE_SECONDS = 180

/**
 * online: se algum número do bot está entregando (null quando não deu para saber, com o banco fora: aí o site não
 * acusa o bot). number: o número no ar e saudável de menor prioridade (sql/020 e 021), ou null se nenhum está.
 * Não saudável é o número conectado cujas respostas pararam de chegar (bot/src/send-health.ts).
 */
export type BotHealth = { online: boolean | null; number: string | null }

export async function botHealth(): Promise<BotHealth> {
  const sql = getSql()
  if (!sql) return { online: null, number: null }
  try {
    const rows = await sql`
      SELECT number FROM bot_numbers
      WHERE healthy AND "seenAt" > NOW() - make_interval(secs => ${BOT_STALE_SECONDS})
      ORDER BY priority, "seenAt" DESC
      LIMIT 1
    `
    const number = normalizeBotNumber(rows[0]?.number as string | undefined)
    return { online: number !== null, number }
  } catch (error) {
    // Sem a tabela (sql/020 não aplicado): vale o sinal único de antes, com o número da variável de ambiente.
    if ((error as { code?: string }).code === "42P01") return legacyHealth()
    console.error("bot status failed", safeErrorMessage(error))
    return { online: null, number: null }
  }
}

async function legacyHealth(): Promise<BotHealth> {
  const sql = getSql()
  if (!sql) return { online: null, number: null }
  try {
    const rows = await sql`
      SELECT "seenAt" > NOW() - make_interval(secs => ${BOT_STALE_SECONDS}) AS online FROM bot_status WHERE id = 1
    `
    const online = rows[0]?.online === true
    return { online, number: online ? botNumber() : null }
  } catch (error) {
    // Sem a tabela (sql/013_bot_status.sql não aplicado), nenhum bot deu sinal ainda.
    if ((error as { code?: string }).code === "42P01") return { online: false, number: null }
    console.error("bot status failed", safeErrorMessage(error))
    return { online: null, number: null }
  }
}

/** Número para abrir a conversa agora: o que está no ar, ou o da variável de ambiente quando não deu para saber. */
export async function activeBotNumber(): Promise<string | null> {
  const { number } = await botHealth()
  return number ?? botNumber()
}
