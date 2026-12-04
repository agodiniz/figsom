import { getSql } from "@/lib/db"
import {
  COMMENTS_PAGE_SIZE,
  REPLIES_PER_COMMENT,
  decodeCommentCursor,
  displayName,
  encodeCommentCursor,
  type CommentPage,
  type StickerComment,
} from "@/lib/comments"
import { isReaction, parseReactionList, TOP_REACTIONS } from "@/lib/reactions"

type Sql = NonNullable<ReturnType<typeof getSql>>

type CommentRow = {
  id: string
  parentId: string | null
  body: string
  createdAt: string | Date
  cursorAt: string
  name: string | null
  mine: boolean
  reactionCount: number | string | null
  topReactions: unknown
  myReaction: string | null
}

/** Colunas de um comentário: autor, reações e a reação de quem pede (`viewer`, null sem conta). */
function commentColumns(sql: Sql, viewer: string | null) {
  return sql`
    c.id, c."parentId", c.body, c."createdAt", c."createdAt"::text AS "cursorAt", u.name,
    (c."userId" = ${viewer}::text) IS TRUE AS mine,
    (SELECT count(*) FROM comment_reactions r WHERE r."commentId" = c.id) AS "reactionCount",
    (SELECT array_agg(t.reaction ORDER BY t.n DESC, t.reaction) FROM (
      SELECT r.reaction, count(*) AS n FROM comment_reactions r WHERE r."commentId" = c.id
      GROUP BY r.reaction ORDER BY n DESC, r.reaction LIMIT ${TOP_REACTIONS}
    ) AS t) AS "topReactions",
    (SELECT r.reaction FROM comment_reactions r WHERE r."commentId" = c.id AND r."userId" = ${viewer}::text) AS "myReaction"
  `
}

function mapComment(row: CommentRow): StickerComment {
  const created = row.createdAt instanceof Date ? row.createdAt : new Date(row.createdAt)
  return {
    id: row.id,
    parentId: row.parentId ?? null,
    body: row.body,
    createdAt: Number.isNaN(created.getTime()) ? new Date(0).toISOString() : created.toISOString(),
    author: { name: displayName(row.name) },
    mine: row.mine === true,
    reactionCount: Number(row.reactionCount) || 0,
    topReactions: parseReactionList(row.topReactions),
    myReaction: isReaction(row.myReaction) ? row.myReaction : null,
  }
}

/** Figurinha que aceita comentário: pública e no ar. */
export async function commentableSticker(sql: Sql, stickerId: string) {
  const rows = await sql`SELECT 1 FROM stickers WHERE id = ${stickerId} AND NOT "isPrivate" AND "hiddenAt" IS NULL`
  return rows.length > 0
}

/** Comentários no ar da figurinha, com as respostas (o mesmo número que o feed mostra). */
export async function commentCount(sql: Sql, stickerId: string) {
  const rows = (await sql`
    SELECT count(*) AS n FROM sticker_comments WHERE "stickerId" = ${stickerId} AND "hiddenAt" IS NULL
  `) as { n: number | string }[]
  return Number(rows[0]?.n) || 0
}

/**
 * Uma página de comentários, mais novos primeiro, cada um com as respostas (mais antigas primeiro). Resposta de
 * comentário fora do ar não aparece, nem a resposta fora do ar.
 */
export async function listComments(sql: Sql, stickerId: string, viewer: string | null, cursor: unknown): Promise<CommentPage> {
  const after = decodeCommentCursor(cursor)
  const rows = (await sql`
    SELECT ${commentColumns(sql, viewer)}
    FROM sticker_comments c JOIN "user" u ON u.id = c."userId"
    WHERE c."stickerId" = ${stickerId} AND c."parentId" IS NULL AND c."hiddenAt" IS NULL
      AND (${after?.createdAt ?? null}::timestamptz IS NULL
        OR (c."createdAt", c.id) < (${after?.createdAt ?? null}::timestamptz, ${after?.id ?? null}::text))
    ORDER BY c."createdAt" DESC, c.id DESC
    LIMIT ${COMMENTS_PAGE_SIZE + 1}
  `) as CommentRow[]
  const page = rows.slice(0, COMMENTS_PAGE_SIZE)
  const ids = page.map((row) => row.id)
  const replyRows = ids.length
    ? ((await sql`
        SELECT * FROM (
          SELECT ${commentColumns(sql, viewer)},
            row_number() OVER (PARTITION BY c."parentId" ORDER BY c."createdAt" DESC, c.id DESC) AS n
          FROM sticker_comments c JOIN "user" u ON u.id = c."userId"
          WHERE c."parentId" = ANY(${ids}::text[]) AND c."hiddenAt" IS NULL
        ) AS replies
        WHERE n <= ${REPLIES_PER_COMMENT}
        ORDER BY "createdAt", id
      `) as CommentRow[])
    : []
  const replies = new Map<string, StickerComment[]>()
  for (const row of replyRows) {
    const list = replies.get(row.parentId ?? "") ?? []
    list.push(mapComment(row))
    replies.set(row.parentId ?? "", list)
  }
  const last = page.at(-1)
  return {
    comments: page.map((row) => ({ ...mapComment(row), replies: replies.get(row.id) ?? [] })),
    nextCursor: rows.length > COMMENTS_PAGE_SIZE && last ? encodeCommentCursor(last.cursorAt, last.id) : null,
    commentCount: await commentCount(sql, stickerId),
  }
}

/**
 * Grava o comentário (ou a resposta) e devolve como a tela mostra. Responder uma resposta responde o comentário
 * dela: só existe um nível. Null quando a figurinha ou o comentário respondido não existe (ou saiu do ar).
 */
export async function createComment(
  sql: Sql,
  { stickerId, userId, body, parentId }: { stickerId: string; userId: string; body: string; parentId: string | null },
): Promise<StickerComment | null> {
  const id = crypto.randomUUID()
  const saved = (await sql`
    WITH target AS (
      SELECT s.id FROM stickers s WHERE s.id = ${stickerId} AND NOT s."isPrivate" AND s."hiddenAt" IS NULL
    ),
    parent AS (
      SELECT coalesce(p."parentId", p.id) AS id FROM sticker_comments p
      WHERE p.id = ${parentId}::text AND p."stickerId" = ${stickerId} AND p."hiddenAt" IS NULL
    )
    INSERT INTO sticker_comments (id, "stickerId", "userId", "parentId", body)
    SELECT ${id}, target.id, ${userId}, (SELECT id FROM parent), ${body} FROM target
    WHERE ${parentId}::text IS NULL OR EXISTS (SELECT 1 FROM parent)
    RETURNING id
  `) as { id: string }[]
  if (!saved[0]) return null
  const rows = (await sql`
    SELECT ${commentColumns(sql, userId)} FROM sticker_comments c JOIN "user" u ON u.id = c."userId" WHERE c.id = ${id}
  `) as CommentRow[]
  return rows[0] ? mapComment(rows[0]) : null
}

/**
 * Apaga o comentário da própria conta (e as respostas dele). Só comentário no ar: o que saiu por denúncia espera a
 * revisão. Sem denúncia no comentário nem nas respostas, apaga de vez. Com denúncia, só tira do ar e marca
 * "deletedAt": apagar levaria as denúncias junto (ON DELETE CASCADE) e sumiria com a prova antes da revisão
 * (README, Moderação). False quando não é dela, não existe ou já saiu do ar.
 */
export async function deleteComment(sql: Sql, { stickerId, commentId, userId }: { stickerId: string; commentId: string; userId: string }) {
  const deleted = await sql`
    DELETE FROM sticker_comments
    WHERE id = ${commentId} AND "stickerId" = ${stickerId} AND "userId" = ${userId} AND "hiddenAt" IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM comment_reports r JOIN sticker_comments x ON x.id = r."commentId"
        WHERE x.id = ${commentId} OR x."parentId" = ${commentId}
      )
    RETURNING id
  `
  if (deleted.length > 0) return true
  // Tem denúncia (ou não é dela): guarda o comentário e as respostas no ar, fora da folha.
  const kept = await sql`
    WITH target AS (
      SELECT id FROM sticker_comments
      WHERE id = ${commentId} AND "stickerId" = ${stickerId} AND "userId" = ${userId} AND "hiddenAt" IS NULL
    )
    UPDATE sticker_comments c SET "hiddenAt" = NOW(), "deletedAt" = NOW()
    WHERE c."hiddenAt" IS NULL AND (c.id IN (SELECT id FROM target) OR c."parentId" IN (SELECT id FROM target))
    RETURNING c.id
  `
  return kept.length > 0
}

/** Total e reações mais usadas de um comentário. */
export async function commentReactionSummary(sql: Sql, commentId: string) {
  const rows = (await sql`
    SELECT reaction, count(*) AS n FROM comment_reactions WHERE "commentId" = ${commentId}
    GROUP BY reaction ORDER BY n DESC, reaction
  `) as { reaction: string; n: number | string }[]
  return {
    reactionCount: rows.reduce((total, row) => total + (Number(row.n) || 0), 0),
    topReactions: parseReactionList(rows.map((row) => row.reaction)),
  }
}
