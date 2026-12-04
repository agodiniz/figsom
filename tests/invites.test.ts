import assert from "node:assert/strict"
import test from "node:test"
import { inviteExtraToday } from "../lib/free-quota.ts"
import { isInviteCode, newInviteCode } from "../lib/invites.ts"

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
