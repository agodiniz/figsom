import { getSql } from "@/lib/db"
import type { CreditPackage } from "@/lib/credit-packages"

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
 * A pessoa fechou o Pix sem pagar. A AbacatePay não cancela cobrança Pix, então o pedido só sai de pendente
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
