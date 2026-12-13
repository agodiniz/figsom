import { NextResponse } from "next/server"
import { posthogVisitor, identifyServer, trackServer } from "@/lib/analytics-server"
import { appConfig } from "@/lib/app-config"
import { creditFailure } from "@/lib/credit-api"
import { crossSite, json, readJson, requireUser } from "@/lib/pack-api"
import { isUuid } from "@/lib/pack-rules"
import { phoneStatus } from "@/lib/phone-confirmation"
import { checkPix, createPix, pixDevMode, pixProvider } from "@/lib/pix"
import {
  attachPlanPix,
  createPlanOrder,
  expirePlanOrder,
  failPlanOrder,
  findPlanOption,
  getPlanOrder,
  markPlanPaid,
  planProps,
  planStatus,
  type PlanOrder,
} from "@/lib/plan"
import { findOfferPoint, PIX_EXPIRES_SECONDS, planPixDescription } from "@/lib/plan-options"
import { limitRequest } from "@/lib/shared-rate-limit"

/** POST { opcao, ponto }: cria o pedido do plano e o Pix. O preço vem da configuração, nunca do navegador. */
export async function POST(request: Request) {
  const user = await requireUser(request, "Entre na sua conta para assinar.")
  if (user instanceof NextResponse) return user
  if (!pixProvider()) return json({ error: "Os pagamentos ainda não estão configurados." }, 503)

  const limited =
    crossSite(request) ??
    (await limitRequest(request, "plan-pix", 10, 10 * 60 * 1000, {
      userId: user.id,
      message: "Muitos Pix seguidos. Espera um pouco e tenta de novo.",
    }))
  if (limited) return limited

  const body = await readJson(request)
  const option = findPlanOption(body.opcao)
  if (!option) return json({ error: "Escolhe uma das opções do plano." }, 400)

  let orderId: string | null = null
  try {
    // O bot só reconhece conta com o WhatsApp confirmado: sem isso, o plano pago não valeria lá.
    if (!(await phoneStatus(user.id)).verified) {
      return json({ error: "Confirme seu WhatsApp antes de assinar.", confirmar: true }, 409)
    }
    const plan = (await appConfig()).planos[option]
    const renewal = (await planStatus(user.id)).active
    const point = findOfferPoint(body.ponto)
    orderId = await createPlanOrder({ userId: user.id, option, plan, devMode: pixDevMode(), renewal, point })
    const pix = await createPix({
      amountCents: plan.valor,
      description: planPixDescription(option),
      orderId,
      expiresIn: PIX_EXPIRES_SECONDS,
    })
    await attachPlanPix(orderId, pix.pixId)
    await identifyServer(user.id, posthogVisitor(request))
    await trackServer("pix_gerado", user.id, planProps({ opcao: option, amountCents: plan.valor, renovacao: renewal }))
    return json(
      {
        order: { id: orderId, status: "PENDING", opcao: option, amountCents: plan.valor },
        pix: { brCode: pix.brCode, qrCode: pix.qrCode, expiresAt: pix.expiresAt },
      },
      201,
    )
  } catch (error) {
    if (orderId) await failPlanOrder(orderId).catch(() => undefined)
    return creditFailure(error, "create plan pix")
  }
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
