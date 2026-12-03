import { getSql } from "@/lib/db"
import { PackError } from "@/lib/packs"
import { HIDE_AFTER_REPORTS, REPORT_REASONS, type ReportReason } from "@/lib/report-reasons"

const SEVERE = REPORT_REASONS.filter((reason) => reason.severe).map((reason) => reason.id as string)

/**
 * Registra a denúncia (uma por pessoa por figurinha) e tira a figurinha do ar quando o motivo é grave ou
 * quando junta denúncias de pessoas diferentes. Quem revisa volta com "hiddenAt" = NULL (README, Moderação).
 * Devolve null quando a figurinha não existe (ou já saiu do ar).
 */
export async function reportSticker(stickerId: string, reporter: string, reason: ReportReason) {
  const sql = getSql()
  if (!sql) throw new PackError("O banco ainda não está configurado.", 503)
  const found = await sql`
    WITH target AS (SELECT id FROM stickers WHERE id = ${stickerId} AND "hiddenAt" IS NULL)
    INSERT INTO sticker_reports ("stickerId", reporter, reason)
    SELECT id, ${reporter}, ${reason} FROM target
    ON CONFLICT DO NOTHING
    RETURNING "stickerId"
  `
  const exists =
    found.length > 0 || (await sql`SELECT 1 FROM stickers WHERE id = ${stickerId} AND "hiddenAt" IS NULL`).length > 0
  if (!exists) return null
  const hidden = await sql`
    UPDATE stickers SET "hiddenAt" = NOW()
    WHERE id = ${stickerId} AND "hiddenAt" IS NULL AND (
      EXISTS (SELECT 1 FROM sticker_reports WHERE "stickerId" = ${stickerId} AND reason = ANY(${SEVERE}))
      OR (SELECT count(*) FROM sticker_reports WHERE "stickerId" = ${stickerId}) >= ${HIDE_AFTER_REPORTS}
    )
    RETURNING id
  `
  return { hidden: hidden.length > 0 }
}
