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
    RETURNING id
  `
  return { hidden: hidden.length > 0 }
}
