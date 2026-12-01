import assert from "node:assert/strict"
import test from "node:test"
import { isDevKey, parsePaymentEvent, signWebhookBody, verifyWebhook } from "../lib/abacatepay.ts"
import { CREDIT_PACKAGES, findCreditPackage, pixDescription } from "../lib/credit-packages.ts"

const SECRET = "a".repeat(64)

const paidEvent = JSON.stringify({
  id: "log_Qw8eR2tY4uI6oP1aS3dF5gH7",
  event: "transparent.completed",
  apiVersion: 2,
  devMode: true,
  data: {
    transparent: {
      id: "pix_char_mXq2Lk7vB9nR4sT8yW1zC6dF",
      externalId: "0b6b2f0e-6a4f-4d0e-9f7a-1c2d3e4f5a6b",
      amount: 990,
      status: "PAID",
      devMode: true,
      metadata: { orderId: "0b6b2f0e-6a4f-4d0e-9f7a-1c2d3e4f5a6b" },
    },
    customer: null,
    payerInformation: { method: "PIX" },
  },
})

test("webhook passes only with the right secret and a signature of the raw body", () => {
  const signature = signWebhookBody(paidEvent)
  assert.equal(verifyWebhook({ rawBody: paidEvent, secret: SECRET, signature, expectedSecret: SECRET }), true)
  assert.equal(verifyWebhook({ rawBody: paidEvent, secret: "b".repeat(64), signature, expectedSecret: SECRET }), false)
  assert.equal(verifyWebhook({ rawBody: paidEvent, secret: null, signature, expectedSecret: SECRET }), false)
  assert.equal(verifyWebhook({ rawBody: paidEvent, secret: SECRET, signature: null, expectedSecret: SECRET }), false)
  const tampered = paidEvent.replace('"amount":990', '"amount":99000')
  assert.equal(verifyWebhook({ rawBody: tampered, secret: SECRET, signature, expectedSecret: SECRET }), false)
  const reserialized = JSON.stringify(JSON.parse(paidEvent), null, 2)
  assert.equal(verifyWebhook({ rawBody: reserialized, secret: SECRET, signature, expectedSecret: SECRET }), false)
})

test("paid Pix event yields charge id, amount, order and dev mode", () => {
  const event = parsePaymentEvent(paidEvent)
  assert.deepEqual(event, {
    id: "log_Qw8eR2tY4uI6oP1aS3dF5gH7",
    event: "transparent.completed",
    devMode: true,
    pixId: "pix_char_mXq2Lk7vB9nR4sT8yW1zC6dF",
    amountCents: 990,
    status: "PAID",
    orderId: "0b6b2f0e-6a4f-4d0e-9f7a-1c2d3e4f5a6b",
  })
})

test("events outside transparent.* and broken bodies are ignored", () => {
  assert.equal(parsePaymentEvent("not json"), null)
  assert.equal(parsePaymentEvent(JSON.stringify({ event: "checkout.completed", data: {} })), null)
  assert.equal(parsePaymentEvent(JSON.stringify({ event: "transparent.completed", data: { transparent: {} } })), null)
})

test("dev keys are told apart from production keys", () => {
  assert.equal(isDevKey("abc_dev_123"), true)
  assert.equal(isDevKey("abc_prod_123"), false)
})

test("credit packages have unique ids, at least R$ 1,00 and a Pix text the bank accepts", () => {
  assert.equal(new Set(CREDIT_PACKAGES.map((pack) => pack.id)).size, CREDIT_PACKAGES.length)
  for (const pack of CREDIT_PACKAGES) {
    assert.ok(pack.amountCents >= 100)
    assert.match(pixDescription(pack), /^[\x20-\x7E]+$/)
  }
  assert.equal(findCreditPackage("p70")?.credits, 70)
  assert.equal(findCreditPackage("nope"), null)
  assert.equal(findCreditPackage(70), null)
})
