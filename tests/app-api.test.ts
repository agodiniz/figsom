import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"
import { appCodeIdentifier, appProof, challengeOf, isAppChallenge, newAppCode, sameText } from "../lib/app-session.ts"

const root = join(import.meta.dirname, "..", "app/api/app")
const routes = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith("route.ts"))

test("as rotas do app, sem BotID, só leem e sempre passam pelo limite", () => {
  assert.ok(routes.length >= 6)
  for (const file of routes) {
    const code = readFileSync(join(root, file), "utf8")
    assert.match(code, /await limitAppRead\(request\)/, file)
    assert.doesNotMatch(code, /export (async function|const) (POST|PUT|PATCH|DELETE)/, file)
  }
})

test("o app divide o limite com o site: os mesmos baldes de /api/stickers", () => {
  const app = readFileSync(join(root, "../../../lib/app-api.ts"), "utf8")
  const site = readFileSync(join(root, "../stickers/route.ts"), "utf8")
  for (const bucket of [/"gallery", 60, 60 \* 1000/, /"gallery-hour", 600, 60 \* 60 \* 1000/]) {
    assert.match(app, bucket)
    assert.match(site, bucket)
  }
})

test("o perfil do app não manda o id da conta", () => {
  const code = readFileSync(join(root, "perfis/[apelido]/route.ts"), "utf8")
  assert.match(code, /const \{ userId, \.\.\.profile \} = found/)
  assert.doesNotMatch(code, /answer\([^)]*found/)
})

test("o login do app usa desafio PKCE e guarda só o hash do código", () => {
  // Exemplo da RFC 7636, apêndice B.
  assert.equal(challengeOf("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM")
  const code = newAppCode()
  assert.notEqual(code, newAppCode())
  assert.doesNotMatch(appCodeIdentifier(code), new RegExp(code))
  assert.ok(isAppChallenge(challengeOf("x")))
  for (const bad of [null, "", "curto", `${"a".repeat(42)}/`, "a".repeat(44), ["a"]]) assert.equal(isAppChallenge(bad), false)
})

test("a prova do app só vale para a própria sessão e o próprio segredo", () => {
  const proof = appProof("sessao-1", "segredo")
  assert.ok(sameText(proof, appProof("sessao-1", "segredo")))
  assert.equal(sameText(proof, appProof("sessao-2", "segredo")), false)
  assert.equal(sameText(proof, appProof("sessao-1", "outro")), false)
  assert.equal(sameText(proof, ""), false)
})
