import { NextResponse } from "next/server"
import { creditFailure } from "@/lib/credit-api"
import { findCreditPackage, pixDescription } from "@/lib/credit-packages"
import { attachPix, cancelOrder, creditBalance, createOrder, expireOrder, failOrder, getOrder, markPaid } from "@/lib/credits"
import { json, readJson, requireUser } from "@/lib/pack-api"
import { isUuid } from "@/lib/pack-rules"
import { checkPix, createPix, pixDevMode, pixProvider } from "@/lib/pix"
import { clientKey, rateLimit } from "@/lib/rate-limit"

const PIX_EXPIRES_IN = 30 * 60

/** POST { pacote }: cria o pedido e o Pix. Devolve o QR e o copia e cola. */
export async function POST(request: Request) {
  const user = await requireUser(request)
  if (user instanceof NextResponse) return user
  if (!pixProvider()) return json({ error: "Os pagamentos ainda não estão configurados." }, 503)

  const limit = rateLimit(`${clientKey(request, "credit-pix")}:${user.id}`, 10, 10 * 60 * 1000)
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Muitos Pix seguidos. Espera um pouco e tenta de novo." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    )
  }

  const pack = findCreditPackage((await readJson(request)).pacote)
  if (!pack) return json({ error: "Escolhe um dos pacotes." }, 400)

  let orderId: string | null = null
  try {
    orderId = await createOrder(user.id, pack, pixDevMode())
    const pix = await createPix({
      amountCents: pack.amountCents,
      description: pixDescription(pack),
      orderId,
      expiresIn: PIX_EXPIRES_IN,
    })
    await attachPix(orderId, pix.pixId)
    return json(
      {
        order: { id: orderId, status: "PENDING", credits: pack.credits, amountCents: pack.amountCents },
        pix: { brCode: pix.brCode, qrCode: pix.qrCode, expiresAt: pix.expiresAt },
      },
      201,
    )
  } catch (error) {
    if (orderId) await failOrder(orderId).catch(() => undefined)
    return creditFailure(error, "create pix")
  }
}

/**
 * GET ?pedido=<id>: status do pedido e saldo. Reserva do webhook: se o pedido ainda está pendente,
 * pergunta ao provedor do Pix e credita aqui mesmo quando o Pix já foi pago.
 */
export async function GET(request: Request) {
  const user = await requireUser(request)
  if (user instanceof NextResponse) return user
  const orderId = new URL(request.url).searchParams.get("pedido")
  if (!isUuid(orderId)) return json({ error: "Pedido inválido." }, 400)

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
