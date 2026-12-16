import { NextResponse } from "next/server"
import { abacateApiKey, abacateWebhookSecret, isDevKey, parsePaymentEvent, verifyWebhook } from "@/lib/abacatepay"
import { markCardPaid, markCardRefunded } from "@/lib/cards"
import { markPaid, markRefunded } from "@/lib/credits"
import { markPlanPaid, markPlanRefunded } from "@/lib/plan"
import { safeErrorMessage } from "@/lib/sanitize"

/**
 * Webhook v2 da AbacatePay. Cadastre https://<site>/api/webhooks/abacatepay com os eventos
 * transparent.completed e transparent.refunded, e o mesmo secret de ABACATEPAY_WEBHOOK_SECRET.
 *
 * 401 quando secret ou assinatura não conferem (a AbacatePay não tenta de novo).
 * 500 quando o banco falha, para a AbacatePay reenviar. Creditar é idempotente, então reenvio não duplica.
 */
export async function POST(request: Request) {
  const expectedSecret = abacateWebhookSecret()
  const apiKey = abacateApiKey()
  if (!expectedSecret || !apiKey) return reply({ error: "Pagamentos não configurados." }, 503)

  const rawBody = await request.text()
  const secret = request.headers.get("x-webhook-secret") ?? new URL(request.url).searchParams.get("webhookSecret")
  const signature = request.headers.get("x-webhook-signature")
  if (!verifyWebhook({ rawBody, secret, signature, expectedSecret })) return reply({ error: "Unauthorized" }, 401)

  const event = parsePaymentEvent(rawBody)
  if (!event) return reply({ ok: true, ignored: "evento sem uso aqui" })

  // Pagamento simulado do Modo Teste nunca credita com a chave de produção, e vice-versa.
  if (event.devMode !== isDevKey(apiKey)) return reply({ ok: true, ignored: "ambiente diferente" })

  try {
    if (event.event === "transparent.completed" && event.status === "PAID") {
      // O Pix é do plano, do cartão ou de um pedido de créditos antigo.
      const credited =
        (await markPaid(event.pixId, event.amountCents)) ||
        (await markPlanPaid(event.pixId, event.amountCents)) ||
        (await markCardPaid(event.pixId, event.amountCents))
      return reply({ ok: true, credited })
    }
    if (event.event === "transparent.refunded") {
      const refunded =
        (await markRefunded(event.pixId)) ||
        (await markPlanRefunded(event.pixId)) ||
        (await markCardRefunded(event.pixId))
      return reply({ ok: true, refunded })
    }
    return reply({ ok: true, ignored: event.event })
  } catch (error) {
    console.error("abacatepay webhook failed", event.event, safeErrorMessage(error))
    return reply({ error: "Falha ao processar." }, 500)
  }
}

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } })
}
