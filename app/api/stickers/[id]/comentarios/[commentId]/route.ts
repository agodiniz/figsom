import { trackFeedFromRequest } from "@/lib/analytics-feed-server"
import { commentCount, deleteComment } from "@/lib/comments-db"
import { getSql } from "@/lib/db"
import { crossSite, json, requireUser } from "@/lib/pack-api"
import { isUuid } from "@/lib/pack-rules"
import { safeErrorMessage } from "@/lib/sanitize"
import { limitRequest } from "@/lib/shared-rate-limit"

/** DELETE: apaga o próprio comentário (e as respostas dele). Responde o novo total da figurinha. */
export async function DELETE(request: Request, { params }: RouteContext<"/api/stickers/[id]/comentarios/[commentId]">) {
  const user = await requireUser(request, "Entre na sua conta para apagar o comentário.")
  if (user instanceof Response) return user
  const blocked =
    crossSite(request) ??
    (await limitRequest(request, "comments-delete", 30, 60 * 1000, {
      userId: user.id,
      message: "Calma aí. Espera um pouco antes de apagar de novo.",
    }))
  if (blocked) return blocked
  const { id, commentId } = await params
  if (!isUuid(id) || !isUuid(commentId)) return json({ error: "Esse comentário não existe mais." }, 404)
  const sql = getSql()
  if (!sql) return json({ error: "O feed ainda não está configurado." }, 503)
  try {
    if (!(await deleteComment(sql, { stickerId: id, commentId, userId: user.id }))) {
      return json({ error: "Esse comentário não existe mais ou não é seu." }, 404)
    }
    const total = await commentCount(sql, id)
    await trackFeedFromRequest(sql, "feed_conteudo_removido", {
      request,
      stickerId: id,
      userId: user.id,
      context: null,
      properties: { alvo: "comentario", comentario_id: commentId, removido_por: "autor", motivo: null, horas_ate_remocao: null },
    })
    return json({ ok: true, commentCount: total })
  } catch (error) {
    console.error("delete comment failed", safeErrorMessage(error))
    return json({ error: "Não deu para apagar agora. Tenta de novo." }, 500)
  }
}
