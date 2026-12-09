import { captureServer } from "@/lib/analytics-server"
import { parseFeedContext } from "@/lib/feed-analytics"
import { crossSite, json, readJson, requireUser } from "@/lib/pack-api"
import { notify } from "@/lib/notifications"
import { normalizeHandle } from "@/lib/profiles"
import { safeErrorMessage } from "@/lib/sanitize"
import { MAX_RECIPIENTS, ShareError, shareSticker } from "@/lib/shares-db"
import { limitRequest } from "@/lib/shared-rate-limit"

/** Envios por conta e minuto: mandar para os amigos, não disparar para todo mundo. */
const SHARES_PER_MINUTE = 20

/**
 * POST { apelidos: string[], contexto? }: envia a figurinha para os amigos (quem se segue mutuamente com a conta),
 * que recebem em /recebidas. Pede conta. Responde quantos receberam.
 */
export async function POST(request: Request, { params }: RouteContext<"/api/stickers/[id]/enviar">) {
  const user = await requireUser(request, "Entre na sua conta para enviar figurinhas para amigos.")
  if (user instanceof Response) return user
  const blocked =
    crossSite(request) ??
    (await limitRequest(request, "shares", SHARES_PER_MINUTE, 60 * 1000, {
      userId: user.id,
      message: "Calma aí. Espera um pouco antes de enviar mais.",
    }))
  if (blocked) return blocked
  const { id } = await params
  const body = await readJson(request)
  const handles = (Array.isArray(body.apelidos) ? body.apelidos : [])
    .slice(0, MAX_RECIPIENTS)
    .map((value) => (typeof value === "string" ? normalizeHandle(value) : null))
    .filter((value): value is string => Boolean(value))
  if (handles.length === 0) return json({ error: "Escolha pelo menos uma pessoa." }, 400)
  try {
    const result = await shareSticker(user.id, id, handles)
    const spot = parseFeedContext(body.contexto)
    await captureServer("feed_figurinha_enviada_amigo", user.id, {
      figurinha_id: id,
      qtd_destinatarios: result.sent,
      superficie: spot.superficie,
    })
    for (const recipientId of result.recipientIds) {
      await notify({ userId: recipientId, kind: "envio", actorId: user.id, stickerId: id })
    }
    return json({ sent: result.sent })
  } catch (error) {
    if (error instanceof ShareError) return json({ error: error.message }, error.status)
    console.error("share failed", safeErrorMessage(error))
    return json({ error: "Não deu para enviar agora. Tenta de novo daqui a pouco." }, 502)
  }
}
