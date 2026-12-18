import { NextResponse } from "next/server"
import { draftCard, ownCard, saveCard } from "@/lib/cards"
import { creditFailure } from "@/lib/credit-api"
import { crossSite, json, readJson, requireUser } from "@/lib/pack-api"
import { limitRequest } from "@/lib/shared-rate-limit"

const LOGIN = "Entre na sua conta para salvar o cartão."

/** GET ?id=<cartão>: o cartão pedido, ou o que a pessoa está montando. */
export async function GET(request: Request) {
  const user = await requireUser(request, LOGIN)
  if (user instanceof NextResponse) return user
  try {
    const id = new URL(request.url).searchParams.get("id")
    return json({ card: id ? await ownCard(user.id, id) : await draftCard(user.id) })
  } catch (error) {
    return creditFailure(error, "read card")
  }
}

/** POST: salva o rascunho (cria quando vem sem id). */
export async function POST(request: Request) {
  const user = await requireUser(request, LOGIN)
  if (user instanceof NextResponse) return user
  const limited =
    crossSite(request) ?? (await limitRequest(request, "card-save", 120, 10 * 60 * 1000, { userId: user.id }))
  if (limited) return limited
  try {
    const card = await saveCard(user.id, await readJson(request))
    return card ? json({ card }) : json({ error: "Esse cartão já não pode mudar." }, 409)
  } catch (error) {
    return creditFailure(error, "save card")
  }
}
