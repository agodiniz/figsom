import { NextResponse } from "next/server"
import { asaasWebhookToken, isAsaasPaidStatus, parseAsaasEvent, verifyAsaasWebhook } from "@/lib/asaas"
import { markCardPaid, markCardRefunded } from "@/lib/cards"
import { markPaid, markRefunded } from "@/lib/credits"
import { markPlanPaid, markPlanRefunded } from "@/lib/plan"
import { safeErrorMessage } from "@/lib/sanitize"

/**
 * Webhook do Asaas. Cadastre https://<site>/api/webhooks/asaas com os eventos PAYMENT_RECEIVED,
 * PAYMENT_CONFIRMED e PAYMENT_REFUNDED, e o token de autenticação igual a ASAAS_WEBHOOK_TOKEN.
 *
 * Todo evento que não é nosso recebe 200: o Asaas pausa a fila depois de 15 falhas seguidas.
 * 500 só quando o banco falha, para o Asaas reenviar. Creditar é idempotente, então reenvio não duplica.
 */
export async function POST(request: Request) {
  const expected = asaasWebhookToken()
  if (!expected) return reply({ error: "Pagamentos não configurados." }, 503)
  if (!verifyAsaasWebhook(request.headers.get("asaas-access-token"), expected)) {
    return reply({ error: "Unauthorized" }, 401)
  }

  const event = parseAsaasEvent(await request.text())
  if (!event) return reply({ ok: true, ignored: "evento sem uso aqui" })
  // Só pagamentos de QR estático criados pelo site interessam.
  if (!event.pixId) return reply({ ok: true, ignored: "cobrança sem QR estático" })

  try {
    if ((event.event === "PAYMENT_RECEIVED" || event.event === "PAYMENT_CONFIRMED") && isAsaasPaidStatus(event.status)) {
      // O Pix é do plano, do cartão ou de um pedido de créditos antigo.
      const credited =
        (await markPaid(event.pixId, event.amountCents)) ||
        (await markPlanPaid(event.pixId, event.amountCents)) ||
        (await markCardPaid(event.pixId, event.amountCents))
      return reply({ ok: true, credited })
    }
    if (event.event === "PAYMENT_REFUNDED") {
      const refunded =
        (await markRefunded(event.pixId)) ||
        (await markPlanRefunded(event.pixId)) ||
        (await markCardRefunded(event.pixId))
      return reply({ ok: true, refunded })
    }
    return reply({ ok: true, ignored: event.event })
  } catch (error) {
    console.error("asaas webhook failed", event.event, safeErrorMessage(error))
    return reply({ error: "Falha ao processar." }, 500)
  }
}

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } })
}
