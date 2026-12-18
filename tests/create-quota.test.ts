import assert from "node:assert/strict"
import test from "node:test"
import { createQuota, offerReason, quotaProps } from "../lib/create-quota.ts"
import { brazilDay, countFor } from "../lib/daily-requests.ts"
import type { CreditStatus } from "../lib/credit-status.ts"
import { isBotRef, soundStickerChatHref, stickerRequestText } from "../lib/whatsapp-bot.ts"

const signedIn = { pending: false, userId: "u1" }

function status(balance: number, free: Partial<NonNullable<CreditStatus["free"]>> | null, plan = false): CreditStatus {
  return {
    userId: "u1",
    balance,
    recharge: null,
    plan: { active: plan, until: plan ? "2099-01-01T00:00:00.000Z" : null },
    free: free ? { left: 0, perDay: 5, verified: true, unlock: 0, ...free } : null,
  }
}

test("the editor knows nothing while the session or the balance is loading", () => {
  assert.equal(createQuota({ pending: true, userId: null }, null).kind, "unknown")
  assert.equal(createQuota(signedIn, null).kind, "unknown")
  assert.equal(createQuota(signedIn, status(0, null)).kind, "unknown")
  assert.equal(createQuota(signedIn, { ...status(0, {}), userId: "someone-else" }).kind, "unknown")
})

test("without an account the site does not guess the quota", () => {
  assert.equal(createQuota({ pending: false, userId: null }, null).kind, "guest")
})

test("an account without a confirmed WhatsApp is asked to confirm before anything else, even with credits", () => {
  assert.deepEqual(createQuota(signedIn, status(10, { verified: false, unlock: 4, left: 1 })), {
    kind: "confirm",
    unlock: 4,
    balance: 10,
  })
})

test("credits first, like the bot, then the free sends, and the offer of the cheapest pack only with none", () => {
  assert.deepEqual(createQuota(signedIn, status(3, { left: 2 })), { kind: "credit", balance: 3 })
  assert.deepEqual(createQuota(signedIn, status(0, { left: 2 })), { kind: "free", left: 2, perDay: 5 })
  const empty = createQuota(signedIn, status(0, { left: 0 }))
  assert.equal(empty.kind, "empty")
  assert.equal(empty.kind === "empty" && empty.pack.id, "p30")
})

test("the offer shows up on the second request of the day without an account, and never for who has free or credits", () => {
  const guest = createQuota({ pending: false, userId: null }, null)
  assert.equal(offerReason(guest, 0, 1), null)
  assert.equal(offerReason(guest, 1, 1), "segundo_pedido")
  assert.equal(offerReason(guest, 3, 2), "segundo_pedido")
  const unconfirmed = createQuota(signedIn, status(0, { verified: false, unlock: 4 }))
  assert.equal(offerReason(unconfirmed, 0, 1), null)
  assert.equal(offerReason(unconfirmed, 1, 1), "segundo_pedido")
  assert.equal(offerReason(createQuota(signedIn, status(0, { left: 0 })), 0, 1), "sem_cota_conta")
  assert.equal(offerReason(createQuota(signedIn, status(0, { left: 2 })), 9, 1), null)
  assert.equal(offerReason(createQuota(signedIn, status(4, { left: 0 })), 9, 1), null)
  assert.equal(offerReason(createQuota({ pending: true, userId: null }, null), 9, 1), null)
  assert.equal(offerReason(createQuota(signedIn, null), 9, 1), null)
})

test("offer events say whether there is an account and a confirmed WhatsApp", () => {
  assert.deepEqual(quotaProps({ kind: "guest" }), { tem_conta: false, whatsapp_confirmado: false })
  assert.deepEqual(quotaProps({ kind: "confirm", unlock: 4 }), { tem_conta: true, whatsapp_confirmado: false })
  assert.deepEqual(quotaProps({ kind: "credit", balance: 1 }), { tem_conta: true, whatsapp_confirmado: true })
  assert.deepEqual(quotaProps({ kind: "unknown" }), { tem_conta: null, whatsapp_confirmado: null })
})

test("the device count belongs to the Brasília day and resets the next day", () => {
  const today = brazilDay(new Date("2026-12-08T02:30:00Z"))
  assert.equal(today, "2026-12-07")
  assert.equal(brazilDay(new Date("2026-12-08T03:30:00Z")), "2026-12-08")
  assert.equal(countFor(JSON.stringify({ day: today, count: 2 }), today), 2)
  assert.equal(countFor(JSON.stringify({ day: "2026-12-06", count: 2 }), today), 0)
  assert.equal(countFor("lixo", today), 0)
  assert.equal(countFor(null, today), 0)
})

test("the bot request carries the site ref only when it is valid", () => {
  const id = "3f2b8c1e-9a4d-4e2f-8b7c-1d2e3f4a5b6c"
  assert.ok(isBotRef("ab12cd34"))
  assert.ok(!isBotRef("AB12CD34"))
  assert.ok(!isBotRef("ab12cd3"))
  assert.equal(stickerRequestText(id, "ab12cd34"), `${stickerRequestText(id)} #ab12cd34`)
  assert.equal(stickerRequestText(id, "nope!"), stickerRequestText(id))
  const href = soundStickerChatHref(id, "5511912345678", "ab12cd34")
  assert.ok(new URL(href!).searchParams.get("text")!.endsWith(`FIG-${id} #ab12cd34`))
})
