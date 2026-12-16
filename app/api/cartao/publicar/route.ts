import { NextResponse } from "next/server"
import { publishCard } from "@/lib/cards"
import { creditFailure } from "@/lib/credit-api"
import { crossSite, json, readJson, requireUser } from "@/lib/pack-api"
import { limitRequest } from "@/lib/shared-rate-limit"

/** POST { id }: gera o link do cartão pago. */
export async function POST(request: Request) {
  const user = await requireUser(request, "Entre na sua conta.")
  if (user instanceof NextResponse) return user
  const limited =
    crossSite(request) ?? (await limitRequest(request, "card-publish", 30, 10 * 60 * 1000, { userId: user.id }))
  if (limited) return limited
  try {
    const result = await publishCard(user.id, (await readJson(request)).id)
    return "error" in result ? json({ error: result.error }, 400) : json({ card: result.card })
  } catch (error) {
    return creditFailure(error, "publish card")
  }
}
