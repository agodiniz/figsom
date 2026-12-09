import { json, requireUser } from "@/lib/pack-api"
import { safeErrorMessage } from "@/lib/sanitize"
import { listReceived, ShareError, unseenCount } from "@/lib/shares-db"

/**
 * GET: quantas figurinhas enviadas por amigos a conta ainda não viu (o ponto no avatar).
 * GET ?cursor=: a próxima página de /recebidas.
 */
export async function GET(request: Request) {
  const user = await requireUser(request, "Entre na sua conta.")
  if (user instanceof Response) return user
  const params = new URL(request.url).searchParams
  try {
    if (params.has("cursor")) return json(await listReceived(user.id, params.get("cursor")))
    return json({ unseen: await unseenCount(user.id) })
  } catch (error) {
    if (error instanceof ShareError) return json({ error: error.message }, error.status)
    console.error("received failed", safeErrorMessage(error))
    return json({ error: "Não deu para carregar agora." }, 502)
  }
}
