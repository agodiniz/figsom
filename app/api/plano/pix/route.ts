import { NextResponse } from "next/server"
import { creditFailure } from "@/lib/credit-api"
import { crossSite, json, requireUser } from "@/lib/pack-api"
import { isUuid } from "@/lib/pack-rules"
import { checkPix } from "@/lib/pix"
import { expirePlanOrder, getPlanOrder, markPlanPaid, planStatus, type PlanOrder } from "@/lib/plan"
import { limitRequest } from "@/lib/shared-rate-limit"

/** O Plano Ilimitado saiu da venda em 17/12: nenhum Pix novo do plano. GET e DELETE ficam para os pedidos já criados. */
export async function POST() {
  return json({ error: "O Plano Ilimitado não está mais à venda. Veja os créditos em /creditos." }, 410)
}

async function ownOrder(request: Request) {
  const user = await requireUser(request)
  if (user instanceof NextResponse) return user
  const orderId = new URL(request.url).searchParams.get("pedido")
  if (!isUuid(orderId)) return json({ error: "Pedido inválido." }, 400)
  // Cada consulta pode perguntar ao provedor do Pix com a nossa chave.
  const limited = await limitRequest(request, "plan-pix-check", 40, 60 * 1000, {
    userId: user.id,
    message: "Muitas consultas seguidas. Espera um pouco.",
  })
  if (limited) return limited
  const order = await getPlanOrder(user.id, orderId)
  return order ?? json({ error: "Pedido não encontrado." }, 404)
}

async function orderResponse(order: PlanOrder) {
  const status = (await getPlanOrder(order.userId, order.id))?.status ?? order.status
  return json({
    order: { id: order.id, status, opcao: order.opcao, amountCents: order.amountCents },
    plan: await planStatus(order.userId),
  })
}

/**
 * GET ?pedido=<id>: status do pedido e o plano. Reserva do webhook: se ainda está pendente, pergunta ao provedor do
 * Pix e ativa aqui mesmo quando já foi pago.
 */
export async function GET(request: Request) {
  try {
    const order = await ownOrder(request)
    if (order instanceof NextResponse) return order
    if (order.status === "PENDING" && order.pixId) {
      const remote = await checkPix(order.pixId)
      if (remote.status === "PAID") await markPlanPaid(order.pixId, remote.amountCents ?? order.amountCents)
      else if (remote.status === "EXPIRED") await expirePlanOrder(order.userId, order.id, "venceu")
    }
    return await orderResponse(order)
  } catch (error) {
    return creditFailure(error, "check plan pix")
  }
}

/** DELETE ?pedido=<id>: a pessoa fechou o Pix. Confere antes se já foi pago; se não, tira o pedido de pendente. */
export async function DELETE(request: Request) {
  const cross = crossSite(request)
  if (cross) return cross
  try {
    const order = await ownOrder(request)
    if (order instanceof NextResponse) return order
    if (order.status === "PENDING" && order.pixId) {
      const remote = await checkPix(order.pixId).catch(() => null)
      if (remote?.status === "PAID") await markPlanPaid(order.pixId, remote.amountCents ?? order.amountCents)
      await expirePlanOrder(order.userId, order.id, "fechou")
    }
    return await orderResponse(order)
  } catch (error) {
    return creditFailure(error, "cancel plan pix")
  }
}
