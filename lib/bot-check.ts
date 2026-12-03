import { NextResponse } from "next/server"
import { checkBotId } from "botid/server"
import { safeErrorMessage } from "@/lib/sanitize"

/**
 * Vercel BotID: o navegador resolve um desafio invisível (instrumentation-client.ts, mesmas rotas de
 * BOT_PROTECTED_ROUTES) e o servidor confere aqui. Não pede chave nem conta em outro serviço.
 * Se a checagem falhar (fora da Vercel, serviço fora do ar), o pedido passa: os limites por IP seguem valendo.
 */
export async function botVerdict() {
  try {
    const verification = await checkBotId()
    return { isBot: verification.isBot && !verification.isVerifiedBot }
  } catch (error) {
    console.error("botid check failed", safeErrorMessage(error))
    return { isBot: false }
  }
}

/** 403 pronto quando o pedido veio de robô; null quando pode seguir. */
export async function blockBots(message = "Não deu para confirmar que é você. Recarrega a página e tenta de novo.") {
  const { isBot } = await botVerdict()
  if (!isBot) return null
  return NextResponse.json({ error: message }, { status: 403, headers: { "Cache-Control": "no-store" } })
}
