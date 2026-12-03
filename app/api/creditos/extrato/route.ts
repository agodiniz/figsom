import { NextResponse } from "next/server"
import { creditFailure } from "@/lib/credit-api"
import { creditStatement, parseStatementCursor } from "@/lib/credits"
import { json, requireUser } from "@/lib/pack-api"
import { limitRequest } from "@/lib/shared-rate-limit"

/** GET ?antes=<cursor>: a próxima página do extrato da Carteira (o "Carregar mais"). */
export async function GET(request: Request) {
  const user = await requireUser(request, "Entre na sua conta para ver o extrato.")
  if (user instanceof NextResponse) return user
  const limited = await limitRequest(request, "credit-statement", 60, 60 * 1000, { userId: user.id })
  if (limited) return limited
  const before = new URL(request.url).searchParams.get("antes")
  if (!parseStatementCursor(before)) return json({ error: "Página do extrato inválida. Atualize a página." }, 400)
  try {
    return json(await creditStatement(user.id, { before }))
  } catch (error) {
    return creditFailure(error, "credit statement")
  }
}
