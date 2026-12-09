import { authorKey, captureServer } from "@/lib/analytics-server"
import { parseFeedContext } from "@/lib/feed-analytics"
import { crossSite, json, readJson, requireUser } from "@/lib/pack-api"
import { notify } from "@/lib/notifications"
import { normalizeHandle } from "@/lib/profiles"
import { ProfileError, setFollow } from "@/lib/profiles-db"
import { safeErrorMessage } from "@/lib/sanitize"
import { limitRequest } from "@/lib/shared-rate-limit"

/** Seguir e deixar de seguir por conta e minuto: dá para mudar de ideia, não para um robô seguir todo mundo. */
const FOLLOWS_PER_MINUTE = 30

/**
 * PUT { contexto? }: segue o perfil do @apelido. DELETE { contexto? }: deixa de seguir. Pede conta.
 * `contexto` (superfície de onde veio o toque) só vai para o evento do PostHog. Responde se segue e quantos seguem.
 */
export async function PUT(request: Request, context: RouteContext<"/api/perfis/[apelido]/seguir">) {
  return handle(request, context, true)
}

export async function DELETE(request: Request, context: RouteContext<"/api/perfis/[apelido]/seguir">) {
  return handle(request, context, false)
}

async function handle(request: Request, { params }: RouteContext<"/api/perfis/[apelido]/seguir">, follow: boolean) {
  const user = await requireUser(request, "Entre na sua conta para seguir as pessoas.")
  if (user instanceof Response) return user
  const blocked =
    crossSite(request) ??
    (await limitRequest(request, "follows", FOLLOWS_PER_MINUTE, 60 * 1000, {
      userId: user.id,
      message: "Calma aí. Espera um pouco antes de seguir mais gente.",
    }))
  if (blocked) return blocked
  const handle = normalizeHandle(decodeURIComponent((await params).apelido))
  if (!handle) return json({ error: "Esse perfil não existe." }, 404)
  const body = await readJson(request)
  try {
    const result = await setFollow(user.id, handle, follow)
    await captureServer(follow ? "perfil_seguido" : "perfil_deixou_de_seguir", user.id, {
      seguido_id: authorKey(result.followedId),
      superficie: parseFeedContext(body.contexto).superficie,
    })
    if (follow && result.following) await notify({ userId: result.followedId, kind: "seguidor", actorId: user.id })
    return json({ following: result.following, followerCount: result.followerCount })
  } catch (error) {
    if (error instanceof ProfileError) return json({ error: error.message }, error.status)
    console.error("follow failed", safeErrorMessage(error))
    return json({ error: "Não deu certo agora. Tenta de novo daqui a pouco." }, 502)
  }
}
