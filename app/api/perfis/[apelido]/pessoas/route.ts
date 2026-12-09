import { getCurrentUser } from "@/lib/auth"
import { json } from "@/lib/pack-api"
import { normalizeHandle } from "@/lib/profiles"
import { getPublicProfile, listFollows } from "@/lib/profiles-db"
import { safeErrorMessage } from "@/lib/sanitize"
import { limitRequest } from "@/lib/shared-rate-limit"

/** GET ?lista=seguidores|seguindo&cursor=: a próxima página das listas do perfil. */
export async function GET(request: Request, { params }: RouteContext<"/api/perfis/[apelido]/pessoas">) {
  const blocked = await limitRequest(request, "follow-lists", 60, 60 * 1000)
  if (blocked) return blocked
  const handle = normalizeHandle(decodeURIComponent((await params).apelido))
  const search = new URL(request.url).searchParams
  const which = search.get("lista") === "seguindo" ? "following" : "followers"
  try {
    const viewer = (await getCurrentUser(request.headers))?.id ?? null
    const profile = handle ? await getPublicProfile(handle, viewer) : null
    if (!profile) return json({ error: "Esse perfil não existe." }, 404)
    return json(await listFollows(profile.userId, which, viewer, search.get("cursor")))
  } catch (error) {
    console.error("follow list failed", safeErrorMessage(error))
    return json({ error: "Não deu para carregar agora." }, 502)
  }
}
