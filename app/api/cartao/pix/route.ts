import { NextResponse } from "next/server"
import { identifyServer, posthogVisitor } from "@/lib/analytics-server"
import { cardPixDescription, findTier, TIERS } from "@/lib/card-rules"
import {
  attachCardPix,
  cardConfig,
  createCardOrder,
  expireCardOrder,
  failCardOrder,
  getCardOrder,
  markCardPaid,
  ownCard,
  type CardOrder,
} from "@/lib/cards"
import { creditFailure } from "@/lib/credit-api"
import { crossSite, json, readJson, requireUser } from "@/lib/pack-api"
import { isUuid } from "@/lib/pack-rules"
import { phoneStatus } from "@/lib/phone-confirmation"
import { checkPix, createPix, pixDevMode, pixProvider } from "@/lib/pix"
import { PIX_EXPIRES_SECONDS } from "@/lib/plan-options"
import { limitRequest } from "@/lib/shared-rate-limit"

/** POST { id, tier }: cria o pedido do cartão e o Pix. O preço vem da configuração, nunca do navegador. */
export async function POST(request: Request) {
  const user = await requireUser(request, "Entre na sua conta para comprar o cartão.")
  if (user instanceof NextResponse) return user
  if (!pixProvider()) return json({ error: "Os pagamentos ainda não estão configurados." }, 503)
  const limited =
    crossSite(request) ??
    (await limitRequest(request, "card-pix", 10, 10 * 60 * 1000, {
      userId: user.id,
      message: "Muitos Pix seguidos. Espera um pouco e tenta de novo.",
    }))
  if (limited) return limited

  const body = await readJson(request)
  const tier = findTier(body.tier)
  if (!tier) return json({ error: "Escolhe um dos cartões." }, 400)

  let orderId: string | null = null
  try {
    // O bot só reconhece conta com o WhatsApp confirmado: sem isso, o plano de bônus não valeria lá.
    if (!(await phoneStatus(user.id)).verified) {
      return json({ error: "Confirme seu WhatsApp antes de comprar.", confirmar: true }, 409)
    }
    const card = await ownCard(user.id, body.id)
    if (!card) return json({ error: "Cartão não encontrado." }, 404)
    if (card.paid) return json({ error: "Esse cartão já está pago." }, 409)
    // Não vende um cartão que não comporta o que a pessoa já montou.
    const rules = TIERS[tier]
    if (card.stickers.length > rules.max || !rules.envelopes.includes(card.envelope)) {
      return json({ error: `O ${rules.name} não comporta o cartão que você montou.` }, 400)
    }
    const config = await cardConfig()
    const amountCents = config.prices[tier]
    orderId = await createCardOrder({
      cardId: card.id,
      userId: user.id,
      tier,
      amountCents,
      bonusDays: config.bonusDays,
      devMode: pixDevMode(),
    })
    const pix = await createPix({
      amountCents,
      description: cardPixDescription(tier),
      orderId,
      expiresIn: PIX_EXPIRES_SECONDS,
    })
    await attachCardPix(orderId, pix.pixId)
    await identifyServer(user.id, posthogVisitor(request))
    return json(
      {
        order: { id: orderId, status: "PENDING", tier, amountCents },
        pix: { brCode: pix.brCode, qrCode: pix.qrCode, expiresAt: pix.expiresAt },
      },
      201,
    )
  } catch (error) {
    if (orderId) await failCardOrder(orderId).catch(() => undefined)
    return creditFailure(error, "create card pix")
  }
}

const answer = (order: CardOrder) => json({ order: { id: order.id, status: order.status, tier: order.tier } })

/** GET ?pedido=<id>: status do pedido. Reserva do webhook: se está pendente, pergunta ao provedor do Pix. */
export async function GET(request: Request) {
  const user = await requireUser(request)
  if (user instanceof NextResponse) return user
  const orderId = new URL(request.url).searchParams.get("pedido")
  if (!isUuid(orderId)) return json({ error: "Pedido inválido." }, 400)
  const limited = await limitRequest(request, "card-pix-check", 40, 60 * 1000, {
    userId: user.id,
    message: "Muitas consultas seguidas. Espera um pouco.",
  })
  if (limited) return limited
  try {
    let order = await getCardOrder(user.id, orderId)
    if (!order) return json({ error: "Pedido não encontrado." }, 404)
    if (order.status === "PENDING" && order.pixId) {
      const remote = await checkPix(order.pixId)
      if (remote.status === "PAID") await markCardPaid(order.pixId, remote.amountCents ?? order.amountCents)
      else if (remote.status === "EXPIRED") await expireCardOrder(order.id)
      order = (await getCardOrder(user.id, orderId)) ?? order
    }
    return answer(order)
  } catch (error) {
    return creditFailure(error, "check card pix")
  }
}
