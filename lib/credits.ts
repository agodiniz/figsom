import { identifyServer, trackServer } from "@/lib/analytics-server"
import { getSql } from "@/lib/db"
import { appConfig } from "@/lib/app-config"
import { LOW_BALANCE, rechargePackage, type CreditPackage } from "@/lib/credit-packages"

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
  const rows = await db()`
    UPDATE credit_orders SET status = 'EXPIRED' WHERE id = ${orderId} AND status = 'PENDING'
    RETURNING "userId", "packageId", "amountCents"
  `
  await trackOrder("pix_expirou", rows[0], { motivo: "venceu" })
}

type OrderRow = { userId: string; packageId: string; amountCents: number }

/**
 * pix_gerado, pix_pago e pix_expirou com o pacote e o valor em reais.
 * `anonId` é o distinct_id do navegador (cookie), quando o pedido veio dele: liga o Pix à visita.
 */
export async function trackOrder(
  event: "pix_gerado" | "pix_pago" | "pix_expirou",
  row: Record<string, unknown> | undefined,
  extra: Record<string, string> = {},
  anonId?: string | null,
) {
  if (!row) return
  const order = row as OrderRow
  await identifyServer(order.userId, anonId)
  const people = event === "pix_pago" ? await buyerProps(order).catch(() => ({})) : {}
  await trackServer(event, order.userId, {
    pacote: order.packageId,
    valor: Number(order.amountCents) / 100,
    ...extra,
    ...people,
  })
}

/**
 * Propriedades da pessoa depois de um Pix pago: saldo, quanto já pagou ao todo (em reais), o último pacote e a data da
 * primeira compra (essa não muda depois). Servem para segmentar quem comprou e quanto.
 */
async function buyerProps(order: OrderRow) {
  const rows = await db()`
    SELECT
      (SELECT COALESCE(SUM(delta), 0)::int FROM credit_ledger WHERE "userId" = ${order.userId}) AS balance,
      (SELECT COALESCE(SUM("amountCents"), 0)::int FROM credit_orders WHERE "userId" = ${order.userId} AND status = 'PAID') AS paid,
      (SELECT MIN("paidAt") FROM credit_orders WHERE "userId" = ${order.userId} AND status = 'PAID') AS first
  `
  const row = rows[0] as { balance: number; paid: number; first: Date | string | null } | undefined
  const first = row?.first ? new Date(row.first).toISOString() : new Date().toISOString()
  return {
    $set: {
      saldo_creditos: Number(row?.balance ?? 0),
      total_pago: Number(row?.paid ?? 0) / 100,
      pacote_ultima_compra: order.packageId,
    },
    $set_once: { primeira_compra_em: first },
  }
}

/**
 * A pessoa fechou o Pix sem pagar. O provedor não cancela o Pix, então o pedido só sai de pendente
 * aqui. Se o banco ainda pagar esse código, markPaid aceita EXPIRED e os créditos entram do mesmo jeito.
 */
export async function cancelOrder(userId: string, orderId: string) {
  const rows = await db()`
    UPDATE credit_orders SET status = 'EXPIRED'
    WHERE id = ${orderId} AND "userId" = ${userId} AND status = 'PENDING'
    RETURNING id, "userId", "packageId", "amountCents"
  `
  await trackOrder("pix_expirou", rows[0], { motivo: "fechou" })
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
      RETURNING id, "userId", credits, "packageId", "amountCents"
    ), credited AS (
      INSERT INTO credit_ledger ("userId", delta, reason, "orderId")
      SELECT "userId", credits, 'purchase', id FROM paid
      ON CONFLICT DO NOTHING
      RETURNING "orderId"
    )
    SELECT p."userId", p."packageId", p."amountCents" FROM paid p JOIN credited c ON c."orderId" = p.id
  `
  await trackOrder("pix_pago", rows[0])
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
 * Envios de hoje (fuso de Brasília) já usados pela conta, e a cota do dia: a do plano, a da conta com o WhatsApp
 * confirmado, ou a de quem não tem conta (o bot trata como sem conta quem não confirmou). `unlock`: quantos por dia a
 * confirmação libera. Mesma conta do bot (bot/src/credits.ts).
 */
export async function freeToday(userId: string) {
  const rows = await db()`
    SELECT
      (SELECT count(*) FROM credit_ledger
       WHERE "userId" = ${userId} AND reason = 'free'
         AND "createdAt" >= date_trunc('day', NOW() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo'
      )::int AS used,
      "phoneVerified" AS verified,
      COALESCE(plano_ativo_ate > NOW(), FALSE) AS plan
    FROM "user" WHERE id = ${userId}
  `
  const { envios } = await appConfig()
  const used = Number(rows[0]?.used ?? 0)
  const verified = Boolean(rows[0]?.verified)
  const plan = Boolean(rows[0]?.plan)
  const perDay = plan ? envios.plano : verified ? envios.comConta : envios.semConta
  const unlock = verified ? 0 : Math.max(0, envios.comConta - envios.semConta)
  return { used, left: Math.max(0, perDay - used), perDay, verified, unlock }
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
  /** Gasto ou envio: de onde veio o pedido ("Pacote Zoeira", "Link do TikTok", "Plano Ilimitado", "Convite"). */
  note: string | null
}

export const STATEMENT_PAGE_SIZE = 30

export type StatementPage = {
  entries: StatementEntry[]
  /** Cursor para a próxima página ("antes" deste lançamento), ou null quando acabou. */
  next: string | null
}

/**
 * Cursor da página: momento exato (microssegundos, que o Date do JavaScript perderia) e id do último lançamento
 * mostrado. "2026-12-03T14:05:09.123456Z_812".
 */
const CURSOR = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z)_(\d{1,18})$/

export function parseStatementCursor(value: string | null | undefined): { at: string; id: string } | null {
  const match = value ? CURSOR.exec(value) : null
  return match ? { at: match[1], id: match[2] } : null
}

/**
 * Lançamentos de crédito do usuário, do mais novo para o mais antigo, uma página por vez. Paginação por cursor
 * (não por OFFSET): um lançamento novo no meio do caminho não repete nem pula linhas. Usa o índice
 * credit_ledger_user_created_idx (sql/008_credit_ledger_detail.sql).
 */
export async function creditStatement(
  userId: string,
  { before, limit = STATEMENT_PAGE_SIZE }: { before?: string | null; limit?: number } = {},
): Promise<StatementPage> {
  const cursor = parseStatementCursor(before)
  const sql = db()
  const rows = await sql`
    SELECT l.id::text AS id, l.delta, l.reason, l."createdAt", o."amountCents", l."stickerId",
           s.title AS "stickerTitle", s."thumbnailUrl", l.note,
           to_char(l."createdAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_at
    FROM credit_ledger l
    LEFT JOIN credit_orders o ON o.id = l."orderId"
    LEFT JOIN stickers s ON s.id = l."stickerId"
    WHERE l."userId" = ${userId}
      AND (${cursor === null} OR (l."createdAt", l.id) < (${cursor?.at ?? null}::timestamptz, ${cursor?.id ?? null}::bigint))
    ORDER BY l."createdAt" DESC, l.id DESC
    LIMIT ${limit + 1}
  `
  const page = rows.slice(0, limit)
  const last = page.at(-1)
  return {
    entries: page.map((row) => ({
      id: String(row.id),
      delta: Number(row.delta),
      reason: row.reason as StatementEntry["reason"],
      createdAt: new Date(row.createdAt as string).toISOString(),
      amountCents: row.amountCents === null ? null : Number(row.amountCents),
      stickerId: (row.stickerId as string | null) ?? null,
      stickerTitle: (row.stickerTitle as string | null) ?? null,
      thumbnailUrl: (row.thumbnailUrl as string | null) ?? null,
      note: (row.note as string | null) ?? null,
    })),
    next: rows.length > limit && last ? `${last.cursor_at}_${last.id}` : null,
  }
}

export type StatementSummary = { added: number; used: number; free: number }

/** Totais do extrato inteiro, não só da página carregada. */
export async function creditSummary(userId: string): Promise<StatementSummary> {
  const rows = await db()`
    SELECT COALESCE(SUM(delta) FILTER (WHERE delta > 0), 0) AS added,
           COALESCE(-SUM(delta) FILTER (WHERE reason = 'sticker'), 0) AS used,
           COUNT(*) FILTER (WHERE reason = 'free') AS free
    FROM credit_ledger
    WHERE "userId" = ${userId}
  `
  const row = rows[0] ?? {}
  return { added: Number(row.added ?? 0), used: Number(row.used ?? 0), free: Number(row.free ?? 0) }
}
