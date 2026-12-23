import { isAppChallenge } from "@/lib/app-session"
import { createAppCode } from "@/lib/auth-app"
import { crossSite, json, packFailure, readJson, requireUser } from "@/lib/pack-api"
import { limitRequest } from "@/lib/shared-rate-limit"

/** POST { desafio }: a pessoa tocou em "Continuar no app" (/entrar/app). Devolve o código que o app troca pela sessão. */
export async function POST(request: Request) {
  const user = await requireUser(request, "Entre na sua conta para continuar no app.")
  if (user instanceof Response) return user
  const blocked = crossSite(request) ?? (await limitRequest(request, "app-login", 20, 60 * 60 * 1000, { userId: user.id }))
  if (blocked) return blocked
  const { desafio } = await readJson(request)
  if (!isAppChallenge(desafio)) return json({ error: "Volte ao app e toque em Entrar de novo." }, 400)
  try {
    const codigo = await createAppCode(user.id, desafio)
    if (!codigo) return json({ error: "O login ainda não está configurado neste site." }, 503)
    return json({ codigo }, 201)
  } catch (error) {
    return packFailure(error, "app login code")
  }
}
