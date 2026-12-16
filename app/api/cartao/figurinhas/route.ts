import { pickableStickers } from "@/lib/cards"
import { getCurrentUser } from "@/lib/auth"
import { creditFailure } from "@/lib/credit-api"
import { json } from "@/lib/pack-api"
import { limitRequest } from "@/lib/shared-rate-limit"

/** GET ?de=acervo|minhas: figurinhas prontas para pôr no cartão. */
export async function GET(request: Request) {
  const limited = await limitRequest(request, "card-pick", 60, 60 * 1000)
  if (limited) return limited
  try {
    const source = new URL(request.url).searchParams.get("de") === "minhas" ? "minhas" : "acervo"
    const user = await getCurrentUser(request.headers)
    return json({ stickers: await pickableStickers(source, user?.id ?? null) })
  } catch (error) {
    return creditFailure(error, "card stickers")
  }
}
