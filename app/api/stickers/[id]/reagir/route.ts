import { trackFeedFromRequest } from "@/lib/analytics-feed-server"
import { getSql } from "@/lib/db"
import { crossSite, json, readJson, requireUser } from "@/lib/pack-api"
import { isUuid } from "@/lib/pack-rules"
import { notifyStickerActivity } from "@/lib/notifications"
import { isReaction } from "@/lib/reactions"
import { safeErrorMessage } from "@/lib/sanitize"
import { limitRequest } from "@/lib/shared-rate-limit"
import { reactionSummary } from "@/lib/stickers"

/** Trocas de reação por conta e minuto: dá para mudar de ideia à vontade, não para um robô martelar. */
const REACTIONS_PER_MINUTE = 60

/**
 * PUT { reaction, contexto? }: reage à figurinha (ou troca a reação). DELETE { contexto? }: tira a reação. Pede conta.
 * `contexto` (superfície, posição, via) só vai para o evento do PostHog (lib/feed-analytics.ts, parseFeedContext).
 * Responde a reação da conta, o total e as mais usadas, para a tela acertar o que mostrou antes da resposta.
 */
export async function PUT(request: Request, context: RouteContext<"/api/stickers/[id]/reagir">) {
  return handle(request, context, "set")
}

export async function DELETE(request: Request, context: RouteContext<"/api/stickers/[id]/reagir">) {
  return handle(request, context, "remove")
}

async function handle(request: Request, { params }: RouteContext<"/api/stickers/[id]/reagir">, action: "set" | "remove") {
  const user = await requireUser(request, "Entre na sua conta para reagir às figurinhas.")
  if (user instanceof Response) return user
  const blocked =
    crossSite(request) ??
    (await limitRequest(request, "reactions", REACTIONS_PER_MINUTE, 60 * 1000, {
      userId: user.id,
      message: "Calma aí. Espera um pouco antes de reagir de novo.",
    }))
  if (blocked) return blocked
  const { id } = await params
  if (!isUuid(id)) return json({ error: "Figurinha não encontrada." }, 404)
  let reaction: string | null = null
  const body = await readJson(request)
  if (action === "set") {
    if (!isReaction(body.reaction)) return json({ error: "Essa reação não existe." }, 400)
    reaction = body.reaction
  }

  const sql = getSql()
  if (!sql) return json({ error: "O feed ainda não está configurado." }, 503)
  try {
    if (reaction) {
      // Só figurinha pública e no ar: id inventado ou privada não ganha reação.
      // `previous`: a reação de antes, lida na mesma foto do banco que o INSERT (para o evento de troca).
      const saved = (await sql`
        WITH previous AS (
          SELECT reaction FROM sticker_reactions WHERE "userId" = ${user.id} AND "stickerId" = ${id}
        )
        INSERT INTO sticker_reactions ("userId", "stickerId", reaction)
        SELECT ${user.id}, s.id, ${reaction} FROM stickers s
        WHERE s.id = ${id} AND NOT s."isPrivate" AND s."hiddenAt" IS NULL
        ON CONFLICT ("userId", "stickerId") DO UPDATE
          SET reaction = excluded.reaction, "createdAt" = now()
        RETURNING reaction, (SELECT reaction FROM previous) AS previous
      `) as { reaction: string; previous: string | null }[]
      if (!saved[0]) return json({ error: "Figurinha não encontrada." }, 404)
      // Trocar gera um só evento, com a anterior: a contagem de quem reagiu não dobra. A mesma de novo não conta.
      if (saved[0].previous !== reaction) {
        await trackFeedFromRequest(sql, "feed_reacao_adicionada", {
          request,
          stickerId: id,
          userId: user.id,
          context: body.contexto,
          properties: { reacao: reaction, reacao_anterior: saved[0].previous ?? null },
        })
        await notifyStickerActivity("reacao", { actorId: user.id, stickerId: id })
      }
    } else {
      const removed = (await sql`
        DELETE FROM sticker_reactions WHERE "userId" = ${user.id} AND "stickerId" = ${id} RETURNING reaction
      `) as { reaction: string }[]
      if (removed[0]) {
        await trackFeedFromRequest(sql, "feed_reacao_removida", {
          request,
          stickerId: id,
          userId: user.id,
          context: body.contexto,
          properties: { reacao: removed[0].reaction },
        })
      }
    }
    return json({ myReaction: reaction, ...(await reactionSummary(sql, id)) })
  } catch (error) {
    console.error("sticker reaction failed", safeErrorMessage(error))
    return json({ error: "Não deu para reagir agora. Tenta de novo." }, 500)
  }
}
