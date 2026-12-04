import assert from "node:assert/strict"
import test from "node:test"
import { inviteExtraToday } from "../lib/free-quota.ts"
import { invitePhoneHash, isInviteCode, newInviteCode } from "../lib/invites.ts"

test("invite codes are 8 readable characters and nothing else passes", () => {
  for (let i = 0; i < 200; i++) assert.ok(isInviteCode(newInviteCode()))
  assert.equal(isInviteCode("ABCD2345"), true)
  assert.equal(isInviteCode("abcd2345"), false)
  assert.equal(isInviteCode("ABCD0O1I"), false)
  assert.equal(isInviteCode("ABCD234"), false)
  assert.equal(isInviteCode("x' OR 1=1"), false)
  assert.equal(isInviteCode(undefined), false)
})

test("invite extra grows with conversions of the day and stops at the cap", () => {
  assert.equal(inviteExtraToday(0), 0)
  assert.equal(inviteExtraToday(1), 2)
  assert.equal(inviteExtraToday(3), 6)
  assert.equal(inviteExtraToday(50), 6)
})

// Valores tirados de invitePhoneHash em bot/src/credits.ts. Se o site e o bot derem hashes diferentes, o mesmo
// número faz valer um convite por cada lado.
test("invite phone hash matches the bot's, with or without the 9", () => {
  const bot = "379072282efd892349bf8f37b0c02d28e0fed6f2ff38b8795c9eba065f242d04"
  assert.equal(invitePhoneHash("5511987654321"), bot)
  assert.equal(invitePhoneHash("551187654321"), bot)
  assert.equal(invitePhoneHash("5521912345678"), "b888cd72f2d838a079769a38b0d92847b284edf2a6d18f31b3b523b7e900f94f")
})
