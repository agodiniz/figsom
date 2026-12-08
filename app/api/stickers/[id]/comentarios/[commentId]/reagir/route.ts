import { trackFeedFromRequest } from "@/lib/analytics-feed-server"
import { commentReactionSummary } from "@/lib/comments-db"
import { getSql } from "@/lib/db"
import { crossSite, json, readJson, requireUser } from "@/lib/pack-api"
import { isUuid } from "@/lib/pack-rules"
import { isReaction } from "@/lib/reactions"
import { safeErrorMessage } from "@/lib/sanitize"
import { limitRequest } from "@/lib/shared-rate-limit"

/** Trocas de reação por conta e minuto, somando todos os comentários. */
const REACTIONS_PER_MINUTE = 60

type Context = RouteContext<"/api/stickers/[id]/comentarios/[commentId]/reagir">

/**
 * PUT { reaction }: reage ao comentário (ou troca a reação). DELETE: tira. Pede conta. As mesmas seis reações das
 * figurinhas. Responde a reação da conta, o total e as mais usadas.
 */
export async function PUT(request: Request, context: Context) {
  return handle(request, context, "set")
}

export async function DELETE(request: Request, context: Context) {
  return handle(request, context, "remove")
}

async function handle(request: Request, { params }: Context, action: "set" | "remove") {
  const user = await requireUser(request, "Entre na sua conta para reagir aos comentários.")
  if (user instanceof Response) return user
  const blocked =
    crossSite(request) ??
    (await limitRequest(request, "comment-reactions", REACTIONS_PER_MINUTE, 60 * 1000, {
      userId: user.id,
      message: "Calma aí. Espera um pouco antes de reagir de novo.",
    }))
  if (blocked) return blocked
  const { id, commentId } = await params
  if (!isUuid(id) || !isUuid(commentId)) return json({ error: "Esse comentário não existe mais." }, 404)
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
      // Só comentário no ar, de figurinha pública e no ar.
      const saved = await sql`
        INSERT INTO comment_reactions ("userId", "commentId", reaction)
        SELECT ${user.id}, c.id, ${reaction} FROM sticker_comments c JOIN stickers s ON s.id = c."stickerId"
        WHERE c.id = ${commentId} AND c."stickerId" = ${id} AND c."hiddenAt" IS NULL
          AND NOT s."isPrivate" AND s."hiddenAt" IS NULL
        ON CONFLICT ("userId", "commentId") DO UPDATE
          SET reaction = excluded.reaction, "createdAt" = now()
        RETURNING reaction
      `
      if (!saved[0]) return json({ error: "Esse comentário não existe mais." }, 404)
      await trackFeedFromRequest(sql, "feed_comentario_reagido", {
        request,
        stickerId: id,
        userId: user.id,
        context: body.contexto,
        properties: { comentario_id: commentId, reacao: reaction },
      })
    } else {
      await sql`DELETE FROM comment_reactions WHERE "userId" = ${user.id} AND "commentId" = ${commentId}`
    }
    return json({ myReaction: reaction, ...(await commentReactionSummary(sql, commentId)) })
  } catch (error) {
    console.error("comment reaction failed", safeErrorMessage(error))
    return json({ error: "Não deu para reagir agora. Tenta de novo." }, 500)
  }
}
