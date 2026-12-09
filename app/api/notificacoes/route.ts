import { json, requireUser } from "@/lib/pack-api"
import { listNotifications, unseenCounts } from "@/lib/notifications"
import { safeErrorMessage } from "@/lib/sanitize"

/**
 * GET: quantas notificações e figurinhas recebidas a conta ainda não viu (o número no avatar e no menu).
 * GET ?cursor=: a próxima página de /notificacoes.
 */
export async function GET(request: Request) {
  const user = await requireUser(request, "Entre na sua conta.")
  if (user instanceof Response) return user
  const params = new URL(request.url).searchParams
  try {
    if (params.has("cursor")) return json(await listNotifications(user.id, params.get("cursor")))
    return json(await unseenCounts(user.id))
  } catch (error) {
    console.error("notifications failed", safeErrorMessage(error))
    return json({ error: "Não deu para carregar agora." }, 502)
  }
}
