import assert from "node:assert/strict"
import test from "node:test"
import { displayName } from "../lib/comments.ts"
import { handleProblem, normalizeHandle, parseCreator, profilePath } from "../lib/profiles.ts"

test("handles are trimmed, lowercased and lose the leading @", () => {
  assert.equal(normalizeHandle("  @Tiago.Diniz "), "tiago.diniz")
  assert.equal(normalizeHandle("@@ana_"), "ana_")
  assert.equal(normalizeHandle(""), null)
  assert.equal(normalizeHandle(42), null)
})

test("handle rules match the database check", () => {
  assert.equal(handleProblem("ana"), null)
  assert.equal(handleProblem("tiago.diniz_10"), null)
  assert.equal(handleProblem("ab"), "length")
  assert.equal(handleProblem("a".repeat(21)), "length")
  assert.equal(handleProblem(null), "length")
  assert.equal(handleProblem(".ana"), "chars")
  assert.equal(handleProblem("ana."), "chars")
  assert.equal(handleProblem("joão"), "chars")
  assert.equal(handleProblem("ana-maria"), "chars")
  assert.equal(handleProblem("x' or 1=1"), "chars")
})

test("reserved and offensive handles are refused", () => {
  assert.equal(handleProblem("admin"), "reserved")
  assert.equal(handleProblem("fig.som"), "reserved")
  assert.equal(handleProblem("suporte_"), "reserved")
  assert.equal(handleProblem("porra"), "words")
  assert.equal(handleProblem("vai.se.foder"), "words")
  assert.equal(handleProblem("p0rr4_123"), "words")
  assert.equal(handleProblem("piranha_do_mar"), null)
})

test("creator comes only with a valid handle and shows the short name", () => {
  assert.deepEqual(parseCreator({ handle: "ana", name: "Ana Maria Souza", following: true, mine: false }, displayName), {
    handle: "ana",
    name: "Ana S.",
    following: true,
    mine: false,
  })
  assert.deepEqual(parseCreator('{"handle":"bia_","name":null}', displayName), {
    handle: "bia_",
    name: "Alguém",
    following: false,
    mine: false,
  })
  assert.equal(parseCreator(null, displayName), null)
  assert.equal(parseCreator({ handle: "<script>" }, displayName), null)
  assert.equal(profilePath("ana.b"), "/perfil/ana.b")
})
