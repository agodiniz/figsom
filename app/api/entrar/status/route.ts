import { loginRequestState } from "@/lib/login-request"
import { crossSite, json, packFailure, readJson } from "@/lib/pack-api"
import { limitRequest } from "@/lib/shared-rate-limit"
import { whatsappEntryEnabled } from "@/lib/whatsapp-entry"

/** POST: o que o bot já respondeu a um código. Só estado: nunca abre sessão. POST para o código não ir na URL. */
export async function POST(request: Request) {
  if (!whatsappEntryEnabled()) return json({ error: "Indisponível." }, 404)
  const blocked = crossSite(request) ?? (await limitRequest(request, "login-status", 90, 60 * 1000))
  if (blocked) return blocked
  const { code } = await readJson(request)
  if (typeof code !== "string" || code.length > 32) return json({ error: "Código inválido." }, 400)
  try {
    return json({ state: await loginRequestState(code) })
  } catch (error) {
    return packFailure(error, "login status")
  }
}
