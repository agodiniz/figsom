import { getSql } from "@/lib/db"
import { PackError } from "@/lib/packs"
import { HIDE_AFTER_REPORTS, HIDE_AFTER_SEVERE_REPORTS, REPORT_REASONS, TRUSTED_ACCOUNT_DAYS, type ReportReason } from "@/lib/report-reasons"

const SEVERE = REPORT_REASONS.filter((reason) => reason.severe).map((reason) => reason.id as string)

export function isSevere(reason: ReportReason) {
  return SEVERE.includes(reason)
}

/**
 * Registra a denúncia (uma por pessoa por figurinha) e tira a figurinha do ar até alguém revisar quando:
 * - o motivo é grave e quem denunciou é conta confiável (e-mail confirmado e mais de TRUSTED_ACCOUNT_DAYS dias);
 * - HIDE_AFTER_SEVERE_REPORTS pessoas diferentes deram motivo grave; ou
 * - HIDE_AFTER_REPORTS pessoas diferentes denunciaram, por qualquer motivo.
 * Assim uma pessoa sozinha, sem conta, não derruba o feed trocando de IP. Quem revisa volta com
 * "hiddenAt" = NULL (README, Moderação). Devolve null quando a figurinha não existe (ou já saiu do ar).
 */
export async function reportSticker(stickerId: string, reporter: string, reason: ReportReason, userId: string | null) {
  const sql = getSql()
  if (!sql) throw new PackError("O banco ainda não está configurado.", 503)
  const found = await sql`
    WITH target AS (SELECT id FROM stickers WHERE id = ${stickerId} AND "hiddenAt" IS NULL),
    account AS (
      SELECT EXISTS (
        SELECT 1 FROM "user"
        WHERE id = ${userId} AND "emailVerified" AND "createdAt" < NOW() - make_interval(days => ${TRUSTED_ACCOUNT_DAYS})
      ) AS trusted
    )
    INSERT INTO sticker_reports ("stickerId", reporter, reason, trusted)
    SELECT target.id, ${reporter}, ${reason}, account.trusted FROM target, account
    ON CONFLICT DO NOTHING
    RETURNING "stickerId"
  `
  const exists =
    found.length > 0 || (await sql`SELECT 1 FROM stickers WHERE id = ${stickerId} AND "hiddenAt" IS NULL`).length > 0
  if (!exists) return null
  const hidden = await sql`
    UPDATE stickers SET "hiddenAt" = NOW()
    WHERE id = ${stickerId} AND "hiddenAt" IS NULL AND (
      EXISTS (SELECT 1 FROM sticker_reports WHERE "stickerId" = ${stickerId} AND reason = ANY(${SEVERE}) AND trusted)
      OR (SELECT count(*) FROM sticker_reports WHERE "stickerId" = ${stickerId} AND reason = ANY(${SEVERE})) >= ${HIDE_AFTER_SEVERE_REPORTS}
      OR (SELECT count(*) FROM sticker_reports WHERE "stickerId" = ${stickerId}) >= ${HIDE_AFTER_REPORTS}
    )
    RETURNING id, (SELECT min("createdAt") FROM sticker_reports WHERE "stickerId" = ${stickerId}) AS "firstReportAt"
  `
  return { hidden: hidden.length > 0, firstReportAt: (hidden[0]?.firstReportAt ?? null) as string | Date | null }
}

/**
 * Denúncia de comentário: o comentário sai do ar ("hiddenAt") até alguém revisar, com as regras da figurinha, mas só
 * denúncia de conta conta. Sem conta a denúncia fica registrada (e a grave avisa a moderação), mas não tira do ar:
 * trocar de IP no celular é fácil, e três IPs calariam o comentário de qualquer pessoa.
 * Devolve null quando o comentário não existe, é de outra figurinha ou já saiu do ar; senão, se saiu do ar e o texto.
 */
export async function reportComment(
  stickerId: string,
  commentId: string,
  reporter: string,
  reason: ReportReason,
  userId: string | null,
) {
  const sql = getSql()
  if (!sql) throw new PackError("O banco ainda não está configurado.", 503)
  const target = (await sql`
    SELECT body FROM sticker_comments WHERE id = ${commentId} AND "stickerId" = ${stickerId} AND "hiddenAt" IS NULL
  `) as { body: string }[]
  if (!target[0]) return null
  await sql`
    WITH account AS (
      SELECT EXISTS (
        SELECT 1 FROM "user"
        WHERE id = ${userId} AND "emailVerified" AND "createdAt" < NOW() - make_interval(days => ${TRUSTED_ACCOUNT_DAYS})
      ) AS trusted
    )
    INSERT INTO comment_reports ("commentId", reporter, reason, trusted)
    SELECT ${commentId}, ${reporter}, ${reason}, account.trusted FROM account
    ON CONFLICT DO NOTHING
  `
  const hidden = await sql`
    UPDATE sticker_comments SET "hiddenAt" = NOW()
    WHERE id = ${commentId} AND "hiddenAt" IS NULL AND (
      EXISTS (SELECT 1 FROM comment_reports WHERE "commentId" = ${commentId} AND reason = ANY(${SEVERE}) AND trusted)
      OR (SELECT count(*) FROM comment_reports
        WHERE "commentId" = ${commentId} AND reason = ANY(${SEVERE}) AND reporter LIKE 'user:%') >= ${HIDE_AFTER_SEVERE_REPORTS}
      OR (SELECT count(*) FROM comment_reports
        WHERE "commentId" = ${commentId} AND reporter LIKE 'user:%') >= ${HIDE_AFTER_REPORTS}
    )
    RETURNING id, (SELECT min("createdAt") FROM comment_reports WHERE "commentId" = ${commentId}) AS "firstReportAt"
  `
  return {
    hidden: hidden.length > 0,
    body: target[0].body,
    firstReportAt: (hidden[0]?.firstReportAt ?? null) as string | Date | null,
  }
}
