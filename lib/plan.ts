/**
 * Pedidos do Plano Ilimitado (sql/040_plano_ilimitado.sql). Ativar e estornar são funções do banco, idempotentes:
 * webhook repetido, consulta de status e webhook chegando juntos não somam o período duas vezes. Só servidor.
 */
import { identifyServer, trackServer } from "@/lib/analytics-server"
import type { Plan, PlanOption } from "@/lib/app-config"
import { CreditError } from "@/lib/credits"
import { getSql } from "@/lib/db"
import { PLAN_OPTIONS } from "@/lib/plan-options"

export type PlanOrder = {
  id: string
  userId: string
  opcao: PlanOption
  dias: number
  amountCents: number
  status: "PENDING" | "PAID" | "EXPIRED" | "REFUNDED" | "FAILED"
  pixId: string | null
  renovacao: boolean
  ponto: string | null
}

function db() {
  const sql = getSql()
  if (!sql) throw new CreditError("O banco ainda não está configurado.", 503)
  return sql
}

export function findPlanOption(value: unknown): PlanOption | null {
  return PLAN_OPTIONS.find((option) => option === value) ?? null
}

export type PlanStatus = { active: boolean; until: string | null; option: PlanOption | null; supporter: boolean }

export async function planStatus(userId: string): Promise<PlanStatus> {
  const rows = await db()`
    SELECT plano_ativo_ate AS until, plano_opcao AS option, apoiador_inicial AS supporter,
           COALESCE(plano_ativo_ate > NOW(), FALSE) AS active
    FROM "user" WHERE id = ${userId}
  `
  const row = rows[0]
  return {
    active: Boolean(row?.active),
    until: row?.until ? new Date(row.until as string).toISOString() : null,
    option: findPlanOption(row?.option),
    supporter: Boolean(row?.supporter),
  }
}

/** Props dos eventos do Pix do plano. */
export function planProps(order: Pick<PlanOrder, "opcao" | "amountCents" | "renovacao">) {
  return { plano: "plano_ilimitado", opcao: order.opcao, valor: Number(order.amountCents) / 100, renovacao: order.renovacao }
}

export async function createPlanOrder(input: {
  userId: string
  option: PlanOption
  plan: Plan
  devMode: boolean
  renewal: boolean
  point: string | null
}) {
  const id = crypto.randomUUID()
  await db()`
    INSERT INTO plan_orders (id, "userId", opcao, dias, "amountCents", "devMode", renovacao, ponto)
    VALUES (${id}, ${input.userId}, ${input.option}, ${input.plan.dias}, ${input.plan.valor}, ${input.devMode},
            ${input.renewal}, ${input.point})
  `
  return id
}

export async function attachPlanPix(orderId: string, pixId: string) {
  await db()`UPDATE plan_orders SET "pixId" = ${pixId} WHERE id = ${orderId}`
}

export async function failPlanOrder(orderId: string) {
  await db()`UPDATE plan_orders SET status = 'FAILED' WHERE id = ${orderId} AND status = 'PENDING'`
}

/** Só o dono lê o pedido. */
export async function getPlanOrder(userId: string, orderId: string): Promise<PlanOrder | null> {
  const rows = await db()`
    SELECT id, "userId", opcao, dias, "amountCents", status, "pixId", renovacao, ponto
    FROM plan_orders WHERE id = ${orderId} AND "userId" = ${userId}
  `
  return (rows[0] as PlanOrder | undefined) ?? null
}

/** Pix vencido ou fechado sem pagar. Se o banco ainda pagar o código, a ativação aceita EXPIRED. */
export async function expirePlanOrder(userId: string, orderId: string, reason: "venceu" | "fechou") {
  const rows = await db()`
    UPDATE plan_orders SET status = 'EXPIRED'
    WHERE id = ${orderId} AND "userId" = ${userId} AND status = 'PENDING'
    RETURNING opcao, "amountCents", renovacao
  `
  if (rows[0]) await trackServer("pix_expirou", userId, { ...planProps(rows[0] as PlanOrder), motivo: reason })
}

/** Pix confirmado. O valor pago precisa ser o do pedido. Devolve true só na primeira vez que ativa. */
export async function markPlanPaid(pixId: string, amountCents: number) {
  const rows = await db()`SELECT * FROM figsom_plan_paid(${pixId}, ${amountCents})`
  const order = rows[0] as PlanOrder | undefined
  if (!order) return false
  await identifyServer(order.userId)
  await trackServer("pix_pago", order.userId, planProps(order))
  await trackServer("plano_ativado", order.userId, { origem: "compra", opcao: order.opcao })
  return true
}

export async function markPlanRefunded(pixId: string) {
  const rows = await db()`SELECT figsom_plan_refund(${pixId}) AS done`
  return Boolean(rows[0]?.done)
}
