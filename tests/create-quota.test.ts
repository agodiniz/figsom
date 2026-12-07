import assert from "node:assert/strict"
import test from "node:test"
import { createQuota, offerPackage } from "../lib/create-quota.ts"
import type { CreditStatus } from "../lib/credit-status.ts"
import { isBotRef, soundStickerChatHref, stickerRequestText } from "../lib/whatsapp-bot.ts"

const signedIn = { pending: false, userId: "u1" }

function status(balance: number, free: Partial<NonNullable<CreditStatus["free"]>> | null, recharge?: string): CreditStatus {
  return {
    userId: "u1",
    balance,
    recharge: recharge ? { packageId: recharge } : null,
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

test("free first, then credits, and the offer only with neither", () => {
  assert.deepEqual(createQuota(signedIn, status(3, { left: 2 })), { kind: "free", left: 2, perDay: 5 })
  assert.deepEqual(createQuota(signedIn, status(3, { left: 0 })), { kind: "credit", balance: 3 })
  const empty = createQuota(signedIn, status(0, { left: 0 }))
  assert.equal(empty.kind, "empty")
  assert.equal(empty.kind === "empty" && empty.perDay, 5)
})

test("the offer suggests the last package bought, or the featured one", () => {
  assert.equal(offerPackage(status(0, {}, "p200")).id, "p200")
  assert.equal(offerPackage(status(0, {}, "gone")).id, "p70")
  assert.equal(offerPackage(null).id, "p70")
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
