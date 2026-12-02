import { getSql } from "@/lib/db"
import { LOW_BALANCE, rechargePackage, type CreditPackage } from "@/lib/credit-packages"
import { FREE_PER_DAY } from "@/lib/free-quota"

/**
 * Pedidos de créditos e saldo. Creditar e estornar são idempotentes: o pedido só muda de estado uma vez
 * e o índice único (orderId, reason) de credit_ledger barra lançamento repetido. Webhook duplicado,
 * consulta de status e webhook chegando juntos não creditam duas vezes.
 */

export type CreditOrder = {
  id: string
  userId: string
  packageId: string
  credits: number
  amountCents: number
  status: "PENDING" | "PAID" | "EXPIRED" | "REFUNDED" | "FAILED"
  pixId: string | null
}

export class CreditError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

function db() {
  const sql = getSql()
  if (!sql) throw new CreditError("O banco ainda não está configurado.", 503)
  return sql
}

export async function createOrder(userId: string, pack: CreditPackage, devMode: boolean) {
  const id = crypto.randomUUID()
  await db()`
    INSERT INTO credit_orders (id, "userId", "packageId", credits, "amountCents", "devMode")
    VALUES (${id}, ${userId}, ${pack.id}, ${pack.credits}, ${pack.amountCents}, ${devMode})
  `
  return id
}

export async function attachPix(orderId: string, pixId: string) {
  await db()`UPDATE credit_orders SET "pixId" = ${pixId} WHERE id = ${orderId}`
}

export async function failOrder(orderId: string) {
  await db()`UPDATE credit_orders SET status = 'FAILED' WHERE id = ${orderId} AND status = 'PENDING'`
}

export async function expireOrder(orderId: string) {
  await db()`UPDATE credit_orders SET status = 'EXPIRED' WHERE id = ${orderId} AND status = 'PENDING'`
}

/**
 * A pessoa fechou o Pix sem pagar. O provedor não cancela o Pix, então o pedido só sai de pendente
 * aqui. Se o banco ainda pagar esse código, markPaid aceita EXPIRED e os créditos entram do mesmo jeito.
 */
export async function cancelOrder(userId: string, orderId: string) {
  const rows = await db()`
    UPDATE credit_orders SET status = 'EXPIRED'
    WHERE id = ${orderId} AND "userId" = ${userId} AND status = 'PENDING'
    RETURNING id
  `
  return rows.length > 0
}

export async function getOrder(userId: string, orderId: string): Promise<CreditOrder | null> {
  const rows = await db()`
    SELECT id, "userId", "packageId", credits, "amountCents", status, "pixId"
    FROM credit_orders WHERE id = ${orderId} AND "userId" = ${userId}
  `
  return (rows[0] as CreditOrder | undefined) ?? null
}

/**
 * Marca o Pix como pago e lança os créditos. O valor pago precisa ser o do pedido.
 * Devolve true só na primeira vez que credita.
 */
export async function markPaid(pixId: string, amountCents: number) {
  const rows = await db()`
    WITH paid AS (
      UPDATE credit_orders SET status = 'PAID', "paidAt" = NOW()
      WHERE "pixId" = ${pixId} AND status IN ('PENDING', 'EXPIRED') AND "amountCents" = ${amountCents}
      RETURNING id, "userId", credits
    )
    INSERT INTO credit_ledger ("userId", delta, reason, "orderId")
    SELECT "userId", credits, 'purchase', id FROM paid
    ON CONFLICT DO NOTHING
    RETURNING "orderId"
  `
  return rows.length > 0
}

/** Estorno: tira de volta os créditos do pedido. O saldo pode ficar negativo se a pessoa já gastou. */
export async function markRefunded(pixId: string) {
  const rows = await db()`
    WITH refunded AS (
      UPDATE credit_orders SET status = 'REFUNDED', "refundedAt" = NOW()
      WHERE "pixId" = ${pixId} AND status = 'PAID'
      RETURNING id, "userId", credits
    )
    INSERT INTO credit_ledger ("userId", delta, reason, "orderId")
    SELECT "userId", -credits, 'refund', id FROM refunded
    ON CONFLICT DO NOTHING
    RETURNING "orderId"
  `
  return rows.length > 0
}

export async function creditBalance(userId: string) {
  const rows = await db()`SELECT COALESCE(SUM(delta), 0)::int AS balance FROM credit_ledger WHERE "userId" = ${userId}`
  return Number(rows[0]?.balance ?? 0)
}

/** Pacote para oferecer a quem está com saldo baixo. null para quem tem saldo ou nunca teve créditos. */
export async function rechargeOffer(userId: string, balance: number) {
  if (balance > LOW_BALANCE) return null
  const rows = await db()`
    SELECT
      EXISTS (SELECT 1 FROM credit_ledger WHERE "userId" = ${userId} AND delta > 0) AS "hadCredits",
      (SELECT "packageId" FROM credit_orders WHERE "userId" = ${userId} AND status = 'PAID'
       ORDER BY "paidAt" DESC LIMIT 1) AS "lastPackage"
  `
  if (!rows[0]?.hadCredits) return null
  return { packageId: rechargePackage((rows[0].lastPackage as string | null) ?? null).id }
}

/**
 * Grátis de hoje (fuso de Brasília) já usadas pelo WhatsApp da conta. O bot só registra as grátis
 * pedidas pelo número cadastrado na conta.
 */
export async function freeToday(userId: string) {
  const rows = await db()`
    SELECT count(*)::int AS used FROM credit_ledger
    WHERE "userId" = ${userId} AND reason = 'free'
      AND "createdAt" >= date_trunc('day', NOW() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo'
  `
  const used = Number(rows[0]?.used ?? 0)
  return { used, left: Math.max(0, FREE_PER_DAY - used), perDay: FREE_PER_DAY }
}

export type FreeToday = Awaited<ReturnType<typeof freeToday>>

export type StatementEntry = {
  id: string
  delta: number
  reason: "purchase" | "refund" | "sticker" | "bonus" | "free"
  createdAt: string
  /** Compra e estorno: valor pago no Pix, em centavos. */
  amountCents: number | null
  /** Gasto ou grátis: figurinha da galeria entregue pelo bot, quando o bot sabe qual foi. */
  stickerId: string | null
  stickerTitle: string | null
  thumbnailUrl: string | null
  /** Gasto: de onde veio o pedido ("Pacote Zoeira", "Link do TikTok"). */
  note: string | null
}

export const STATEMENT_PAGE_SIZE = 100

/** Últimos lançamentos de crédito do usuário, do mais novo para o mais antigo. */
export async function creditStatement(userId: string, limit = STATEMENT_PAGE_SIZE): Promise<StatementEntry[]> {
  const rows = await db()`
    SELECT l.id::text AS id, l.delta, l.reason, l."createdAt", o."amountCents", l."stickerId",
           s.title AS "stickerTitle", s."thumbnailUrl", l.note
    FROM credit_ledger l
    LEFT JOIN credit_orders o ON o.id = l."orderId"
    LEFT JOIN stickers s ON s.id = l."stickerId"
    WHERE l."userId" = ${userId}
    ORDER BY l."createdAt" DESC, l.id DESC
    LIMIT ${limit}
  `
  return rows.map((row) => ({
    id: String(row.id),
    delta: Number(row.delta),
    reason: row.reason as StatementEntry["reason"],
    createdAt: new Date(row.createdAt as string).toISOString(),
    amountCents: row.amountCents === null ? null : Number(row.amountCents),
    stickerId: (row.stickerId as string | null) ?? null,
    stickerTitle: (row.stickerTitle as string | null) ?? null,
    thumbnailUrl: (row.thumbnailUrl as string | null) ?? null,
    note: (row.note as string | null) ?? null,
  }))
}
