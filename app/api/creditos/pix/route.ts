import { NextResponse } from "next/server"
import { creditFailure } from "@/lib/credit-api"
import { cancelOrder, creditBalance, expireOrder, getOrder, markPaid } from "@/lib/credits"
import { crossSite, json, requireUser } from "@/lib/pack-api"
import { isUuid } from "@/lib/pack-rules"
import { checkPix } from "@/lib/pix"
import { limitRequest } from "@/lib/shared-rate-limit"

/** Só para pedidos de créditos já criados: nenhum Pix novo de créditos é gerado (agora é /api/plano/pix). */

/**
 * GET ?pedido=<id>: status do pedido e saldo. Reserva do webhook: se o pedido ainda está pendente,
 * pergunta ao provedor do Pix e credita aqui mesmo quando o Pix já foi pago.
 */
export async function GET(request: Request) {
  const user = await requireUser(request)
  if (user instanceof NextResponse) return user
  const orderId = new URL(request.url).searchParams.get("pedido")
  if (!isUuid(orderId)) return json({ error: "Pedido inválido." }, 400)
  // Cada consulta pode perguntar ao provedor do Pix com a nossa chave: sem limite, uma pessoa em loop
  // esgotava a cota da API e travava o Pix de todo mundo. A tela consulta a cada poucos segundos.
  const limited = await limitRequest(request, "credit-pix-check", 40, 60 * 1000, {
    userId: user.id,
    message: "Muitas consultas seguidas. Espera um pouco.",
  })
  if (limited) return limited

  try {
    const order = await getOrder(user.id, orderId)
    if (!order) return json({ error: "Pedido não encontrado." }, 404)
    let status = order.status
    if (status === "PENDING" && order.pixId) {
      const remote = await checkPix(order.pixId)
      if (remote.status === "PAID") await markPaid(order.pixId, remote.amountCents ?? order.amountCents)
      else if (remote.status === "EXPIRED") await expireOrder(order.id)
      status = (await getOrder(user.id, order.id))?.status ?? status
    }
    return json({ order: { id: order.id, status, credits: order.credits }, balance: await creditBalance(user.id) })
  } catch (error) {
    return creditFailure(error, "check pix")
  }
}

/**
 * DELETE ?pedido=<id>: a pessoa fechou o Pix. Confere antes se já foi pago (pagou e fechou rápido);
 * se não, tira o pedido de pendente. Devolve o status final.
 */
export async function DELETE(request: Request) {
  const user = await requireUser(request)
  if (user instanceof NextResponse) return user
  const orderId = new URL(request.url).searchParams.get("pedido")
  if (!isUuid(orderId)) return json({ error: "Pedido inválido." }, 400)
  const limited =
    crossSite(request) ??
    (await limitRequest(request, "credit-pix-check", 40, 60 * 1000, {
      userId: user.id,
      message: "Muitas consultas seguidas. Espera um pouco.",
    }))
  if (limited) return limited

  try {
    const order = await getOrder(user.id, orderId)
    if (!order) return json({ error: "Pedido não encontrado." }, 404)
    if (order.status === "PENDING" && order.pixId) {
      const remote = await checkPix(order.pixId).catch(() => null)
      if (remote?.status === "PAID") await markPaid(order.pixId, remote.amountCents ?? order.amountCents)
    }
    await cancelOrder(user.id, order.id)
    const status = (await getOrder(user.id, order.id))?.status ?? order.status
    return json({ order: { id: order.id, status, credits: order.credits }, balance: await creditBalance(user.id) })
  } catch (error) {
    return creditFailure(error, "cancel pix")
  }
}
