import { after } from "next/server"
import { getCurrentUser, isAppSession } from "@/lib/auth"
import { hoursSince, trackFeedFromRequest } from "@/lib/analytics-feed-server"
import { getSql } from "@/lib/db"
import { blockBots } from "@/lib/bot-check"
import { sendModerationAlert } from "@/lib/email"
import { crossSite, json, packFailure, readJson } from "@/lib/pack-api"
import { isUuid } from "@/lib/pack-rules"
import { clientKey } from "@/lib/rate-limit"
import { isReportReason } from "@/lib/report-reasons"
import { isSevere, reportComment } from "@/lib/reports"
import { limitRequest } from "@/lib/shared-rate-limit"

/**
 * POST { reason }: denuncia o comentário. Não pede conta, mas sem conta a denúncia não tira o comentário do ar
 * (reportComment em lib/reports.ts).
 */
export async function POST(request: Request, { params }: RouteContext<"/api/stickers/[id]/comentarios/[commentId]/denunciar">) {
  const blocked =
    crossSite(request) ??
    (await limitRequest(request, "report", 10, 60 * 60 * 1000, {
      message: "Você mandou muitas denúncias seguidas. Espera um pouco.",
    })) ??
    ((await isAppSession(request)) ? null : await blockBots())
  if (blocked) return blocked
  const { id, commentId } = await params
  if (!isUuid(id) || !isUuid(commentId)) return json({ error: "Esse comentário não existe mais." }, 404)
  const { reason, contexto } = await readJson(request)
  if (!isReportReason(reason)) return json({ error: "Escolha o motivo da denúncia." }, 400)

  const user = await getCurrentUser(request.headers)
  const reporter = user ? `user:${user.id}` : `ip:${clientKey(request, "report")}`
  try {
    const result = await reportComment(id, commentId, reporter, reason, user?.id ?? null)
    if (!result) return json({ error: "Esse comentário não existe mais." }, 404)
    const sql = getSql()
    if (sql) {
      const event = { request, stickerId: id, userId: user?.id ?? null, context: contexto }
      // O texto do comentário vai só no e-mail da moderação, nunca para o PostHog.
      await trackFeedFromRequest(sql, "feed_figurinha_denunciada", {
        ...event,
        properties: { motivo: reason, alvo: "comentario", comentario_id: commentId },
      })
      if (result.hidden) {
        await trackFeedFromRequest(sql, "feed_conteudo_removido", {
          ...event,
          system: true,
          properties: {
            alvo: "comentario",
            comentario_id: commentId,
            removido_por: "automatico",
            motivo: reason,
            horas_ate_remocao: hoursSince(result.firstReportAt),
          },
        })
      }
    }
    if (result.hidden || isSevere(reason)) {
      after(() =>
        sendModerationAlert(result.hidden ? "Comentário saiu do ar" : "Denúncia grave de comentário", [
          `Figurinha: ${id}`,
          `Comentário: ${commentId}`,
          `Texto: ${result.body}`,
          `Motivo: ${reason}`,
          `Quem denunciou: ${user ? "conta" : "visitante sem conta"}`,
          result.hidden ? "Ele já saiu da figurinha. Revise no Neon (README, Moderação)." : "Ele continua no ar até mais denúncias ou revisão.",
        ]),
      )
    }
    if (result.hidden) console.warn("comment hidden after report", commentId, reason)
    return json({ ok: true, hidden: result.hidden })
  } catch (error) {
    return packFailure(error, "report comment")
  }
}
