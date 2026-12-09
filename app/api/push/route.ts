import { crossSite, json, readJson, requireUser } from "@/lib/pack-api"
import { deletePushSubscription, savePushSubscription } from "@/lib/notifications"
import { safeErrorMessage } from "@/lib/sanitize"
import { limitRequest } from "@/lib/shared-rate-limit"

function validEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 1000) return false
  try {
    return new URL(value).protocol === "https:"
  } catch {
    return false
  }
}

function validKey(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 200 && /^[\w-]+=*$/.test(value)
}

/** POST { endpoint, keys: { p256dh, auth } }: liga o push deste aparelho. DELETE { endpoint }: desliga. Pede conta. */
export async function POST(request: Request) {
  const user = await requireUser(request, "Entre na sua conta para ligar as notificações.")
  if (user instanceof Response) return user
  const blocked = crossSite(request) ?? (await limitRequest(request, "push", 20, 60 * 1000, { userId: user.id }))
  if (blocked) return blocked
  const body = await readJson(request)
  const keys = (body.keys && typeof body.keys === "object" ? body.keys : {}) as Record<string, unknown>
  if (!validEndpoint(body.endpoint) || !validKey(keys.p256dh) || !validKey(keys.auth)) {
    return json({ error: "Inscrição de notificação inválida." }, 400)
  }
  try {
    await savePushSubscription(user.id, { endpoint: body.endpoint, p256dh: keys.p256dh, auth: keys.auth })
    return json({ ok: true })
  } catch (error) {
    console.error("push subscribe failed", safeErrorMessage(error))
    return json({ error: "Não deu para ligar as notificações agora." }, 502)
  }
}

export async function DELETE(request: Request) {
  const user = await requireUser(request, "Entre na sua conta.")
  if (user instanceof Response) return user
  const blocked = crossSite(request)
  if (blocked) return blocked
  const body = await readJson(request)
  if (!validEndpoint(body.endpoint)) return json({ error: "Inscrição de notificação inválida." }, 400)
  try {
    await deletePushSubscription(user.id, body.endpoint)
    return json({ ok: true })
  } catch (error) {
    console.error("push unsubscribe failed", safeErrorMessage(error))
    return json({ error: "Não deu para desligar agora." }, 502)
  }
}
