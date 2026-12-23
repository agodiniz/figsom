import { getCurrentUser, isAppSession } from "@/lib/auth"
import { trackFeedFromRequest } from "@/lib/analytics-feed-server"
import { blockBots } from "@/lib/bot-check"
import { COMMENT_PROBLEM_MESSAGES, commentProblem, normalizeCommentBody } from "@/lib/comments"
import { commentableSticker, commentCount, createComment, listComments } from "@/lib/comments-db"
import { getSql } from "@/lib/db"
import { crossSite, json, readJson, requireUser } from "@/lib/pack-api"
import { notifyStickerActivity } from "@/lib/notifications"
import { isUuid } from "@/lib/pack-rules"
import { safeErrorMessage } from "@/lib/sanitize"
import { limitRequest } from "@/lib/shared-rate-limit"

/** Comentários por conta: por minuto (conversa normal) e por dia (robô que passou do primeiro). */
const COMMENTS_PER_MINUTE = 8
const COMMENTS_PER_DAY = 200

/** GET ?cursor=: uma página de comentários, com as respostas. Não pede conta; com conta, vem a reação dela. */
export async function GET(request: Request, { params }: RouteContext<"/api/stickers/[id]/comentarios">) {
  const blocked = await limitRequest(request, "comments-read", 120, 60 * 1000, {
    message: "Calma aí. Espera um pouco antes de carregar mais comentários.",
  })
  if (blocked) return blocked
  const { id } = await params
  if (!isUuid(id)) return json({ error: "Figurinha não encontrada." }, 404)
  const sql = getSql()
  if (!sql) return json({ error: "O feed ainda não está configurado." }, 503)
  try {
    if (!(await commentableSticker(sql, id))) return json({ error: "Figurinha não encontrada." }, 404)
    const user = await getCurrentUser(request.headers)
    const cursor = new URL(request.url).searchParams.get("cursor")
    return json(await listComments(sql, id, user?.id ?? null, cursor))
  } catch (error) {
    console.error("list comments failed", safeErrorMessage(error))
    return json({ error: "Não deu para carregar os comentários. Tenta de novo." }, 500)
  }
}

/**
 * POST { body, parentId? }: comenta (ou responde um comentário). Pede conta. Palavrão, termo de ódio e link barram
 * o comentário (lib/comments.ts). Responde o comentário como a tela mostra e o novo total.
 */
export async function POST(request: Request, { params }: RouteContext<"/api/stickers/[id]/comentarios">) {
  const user = await requireUser(request, "Entre na sua conta para comentar.")
  if (user instanceof Response) return user
  const blocked =
    crossSite(request) ??
    (await limitRequest(request, "comments", COMMENTS_PER_MINUTE, 60 * 1000, {
      userId: user.id,
      message: "Você comentou muitas vezes seguidas. Espera um pouco.",
    })) ??
    (await limitRequest(request, "comments-day", COMMENTS_PER_DAY, 24 * 60 * 60 * 1000, {
      userId: user.id,
      message: "Você chegou ao limite de comentários de hoje. Volta amanhã.",
    })) ??
    ((await isAppSession(request)) ? null : await blockBots())
  if (blocked) return blocked
  const { id } = await params
  if (!isUuid(id)) return json({ error: "Figurinha não encontrada." }, 404)
  const input = await readJson(request)
  const parentId = input.parentId == null ? null : input.parentId
  if (parentId !== null && !isUuid(parentId)) return json({ error: "Esse comentário não existe mais." }, 404)
  const body = normalizeCommentBody(input.body)
  const problem = commentProblem(body)
  if (problem || !body) return json({ error: COMMENT_PROBLEM_MESSAGES[problem ?? "empty"], problem }, 422)

  const sql = getSql()
  if (!sql) return json({ error: "O feed ainda não está configurado." }, 503)
  try {
    const comment = await createComment(sql, { stickerId: id, userId: user.id, body, parentId })
    if (!comment) {
      return json({ error: parentId ? "Esse comentário não existe mais." : "Figurinha não encontrada." }, 404)
    }
    const total = await commentCount(sql, id)
    // Só o id e o tamanho: o texto do comentário não vai para o PostHog.
    await trackFeedFromRequest(sql, "feed_comentario_enviado", {
      request,
      stickerId: id,
      userId: user.id,
      context: input.contexto,
      properties: {
        comentario_id: comment.id,
        tamanho: Array.from(body).length,
        eh_resposta: Boolean(comment.parentId),
        resposta_a: comment.parentId ?? null,
      },
    })
    await notifyStickerActivity("comentario", {
      actorId: user.id,
      stickerId: id,
      commentId: comment.id,
      parentId: comment.parentId,
    })
    return json({ comment, commentCount: total }, 201)
  } catch (error) {
    console.error("create comment failed", safeErrorMessage(error))
    return json({ error: "Não deu para comentar agora. Tenta de novo." }, 500)
  }
}
