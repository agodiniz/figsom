import assert from "node:assert/strict"
import test from "node:test"
import {
  asaasPixId,
  isAsaasPaidStatus,
  isAsaasPixId,
  isAsaasSandboxKey,
  parseAsaasEvent,
  verifyAsaasWebhook,
} from "../lib/asaas.ts"

const TOKEN = "whsec_" + "a".repeat(40)

const receivedEvent = JSON.stringify({
  id: "evt_05b708f961d739ea7eba7e4db318f621",
  event: "PAYMENT_RECEIVED",
  dateCreated: "2026-12-02 10:00:00",
  payment: {
    object: "payment",
    id: "pay_080225913252",
    customer: "cus_000005219613",
    value: 9.9,
    netValue: 9.9,
    billingType: "PIX",
    status: "RECEIVED",
    pixQrCodeId: "FIGSOM00000000000000ASA",
    externalReference: null,
    deleted: false,
  },
})

test("webhook passes only with the configured token", () => {
  assert.equal(verifyAsaasWebhook(TOKEN, TOKEN), true)
  assert.equal(verifyAsaasWebhook("whsec_" + "b".repeat(40), TOKEN), false)
  assert.equal(verifyAsaasWebhook(null, TOKEN), false)
  assert.equal(verifyAsaasWebhook("", TOKEN), false)
})

test("received Pix event yields the static QR id, amount in cents and status", () => {
  assert.deepEqual(parseAsaasEvent(receivedEvent), {
    id: "evt_05b708f961d739ea7eba7e4db318f621",
    event: "PAYMENT_RECEIVED",
    paymentId: "pay_080225913252",
    pixId: "asaas:FIGSOM00000000000000ASA",
    amountCents: 990,
    status: "RECEIVED",
  })
})

test("value in reais rounds to the right cents", () => {
  const body = JSON.parse(receivedEvent)
  body.payment.value = 24.9
  assert.equal(parseAsaasEvent(JSON.stringify(body))?.amountCents, 2490)
  body.payment.value = 4.99
  assert.equal(parseAsaasEvent(JSON.stringify(body))?.amountCents, 499)
})

test("payments without a static QR carry no pixId, other events and broken bodies are ignored", () => {
  const body = JSON.parse(receivedEvent)
  delete body.payment.pixQrCodeId
  assert.equal(parseAsaasEvent(JSON.stringify(body))?.pixId, null)
  assert.equal(parseAsaasEvent("not json"), null)
  assert.equal(parseAsaasEvent(JSON.stringify({ event: "TRANSFER_CREATED", transfer: {} })), null)
  assert.equal(parseAsaasEvent(JSON.stringify({ event: "PAYMENT_RECEIVED", payment: {} })), null)
})

test("pix ids, keys and statuses", () => {
  assert.equal(isAsaasPixId(asaasPixId("abc")), true)
  assert.equal(isAsaasPixId("pix_char_abc"), false)
  assert.equal(isAsaasSandboxKey("$aact_prod_123"), false)
  assert.equal(isAsaasSandboxKey("$aact_hmlg_123"), true)
  assert.equal(isAsaasPaidStatus("RECEIVED"), true)
  assert.equal(isAsaasPaidStatus("CONFIRMED"), true)
  assert.equal(isAsaasPaidStatus("PENDING"), false)
  assert.equal(isAsaasPaidStatus("REFUNDED"), false)
})
