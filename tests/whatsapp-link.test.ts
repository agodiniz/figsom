import assert from "node:assert/strict"
import { createHash, randomBytes } from "node:crypto"
import test from "node:test"
import { hashLinkToken, isLinkToken } from "../lib/whatsapp-link.ts"

test("one-tap tokens look like the bot's and hash the same way", () => {
  const token = randomBytes(16).toString("base64url")
  assert.ok(isLinkToken(token))
  assert.equal(hashLinkToken(token), createHash("sha256").update(`figsom-whatsapp:${token}`).digest("hex"))
  assert.equal(isLinkToken("curto"), false)
  assert.equal(isLinkToken(`${token}x`), false)
  assert.equal(isLinkToken("a".repeat(21) + "/"), false)
  assert.equal(isLinkToken(undefined), false)
})
