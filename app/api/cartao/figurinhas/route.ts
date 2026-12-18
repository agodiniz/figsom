import { pickableStickers } from "@/lib/cards"
import { isCategory, normalizeSearch } from "@/lib/categories"
import { getCurrentUser } from "@/lib/auth"
import { creditFailure } from "@/lib/credit-api"
import { json } from "@/lib/pack-api"
import { limitRequest } from "@/lib/shared-rate-limit"

/** GET ?de=acervo|minhas&q=&categoria=&pular=: uma página de figurinhas prontas para pôr no cartão. */
export async function GET(request: Request) {
  const limited = await limitRequest(request, "card-pick", 60, 60 * 1000)
  if (limited) return limited
  try {
    const params = new URL(request.url).searchParams
    const source = params.get("de") === "minhas" ? "minhas" : "acervo"
    const category = params.get("categoria")
    const skip = Number(params.get("pular"))
    const user = await getCurrentUser(request.headers)
    return json(
      await pickableStickers(source, user?.id ?? null, {
        search: normalizeSearch(params.get("q")),
        category: isCategory(category) ? category : null,
        offset: Number.isInteger(skip) && skip > 0 ? Math.min(skip, 2000) : 0,
      }),
    )
  } catch (error) {
    return creditFailure(error, "card stickers")
  }
}
