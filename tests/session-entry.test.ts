import assert from "node:assert/strict"
import test from "node:test"
import { redirectForSession, rootEntryRedirects, sessionEntryPath } from "../lib/session-entry.ts"

test("quem entrou em / cai em criar, e a query que importa continua", () => {
  assert.equal(sessionEntryPath(null), "/criar")
  assert.equal(sessionEntryPath("/"), "/criar")
  assert.equal(sessionEntryPath("/?"), "/criar")
  assert.equal(sessionEntryPath("/#feed"), "/criar#feed")
  assert.equal(sessionEntryPath("/#figurinha-abc"), "/criar#figurinha-abc")
  assert.equal(sessionEntryPath("/?c=ABC"), "/criar?c=ABC")
  assert.equal(sessionEntryPath("/?de=bot"), "/criar?de=bot")
  assert.equal(sessionEntryPath("/?q=oi"), "/feed?q=oi")
  assert.equal(sessionEntryPath("/?categoria=memes"), "/feed?categoria=memes")
  assert.equal(sessionEntryPath("/?q=oi&c=ABC"), "/feed?q=oi&c=ABC")
  assert.equal(sessionEntryPath("/creditos?pacote=p70"), "/creditos?pacote=p70")
  assert.equal(sessionEntryPath("/creditos?de=bot"), "/creditos?de=bot")
  assert.equal(sessionEntryPath("/creditos?pacote=p70&de=bot"), "/creditos?pacote=p70&de=bot")
  assert.equal(sessionEntryPath("/whatsapp/token"), "/whatsapp/token")
  assert.equal(sessionEntryPath("/criar"), "/criar")
  assert.equal(sessionEntryPath("/inicio"), "/inicio")
})

test("sessão já aberta não volta para o login nem para a landing", () => {
  assert.equal(redirectForSession("/"), "/criar")
  assert.equal(redirectForSession("/entrar"), "/criar")
  assert.equal(redirectForSession("/cadastro?convite=1"), "/criar")
  assert.equal(redirectForSession("/entrar?volta=%2Fcriar"), "/criar")
  assert.equal(redirectForSession("/creditos?pacote=p70"), "/creditos?pacote=p70")
  assert.equal(redirectForSession("/creditos?de=bot"), "/creditos?de=bot")
  assert.equal(redirectForSession("/whatsapp/abc"), "/whatsapp/abc")
  assert.equal(redirectForSession("/inicio"), "/inicio")
})

test("a busca do feed vem antes do cookie, e o cookie não aponta de volta para /", () => {
  const rules = rootEntryRedirects()
  const feed = rules.findIndex((rule) => rule.destination === "/feed")
  const cookie = rules.findIndex((rule) => rule.has.some((item) => item.type === "cookie"))
  assert.ok(feed >= 0 && cookie > feed)
  assert.ok(rules.filter((rule) => rule.has.some((item) => item.key === "q")).every((rule) => rule.permanent))
  const sessionRules = rules.filter((rule) => rule.has.some((item) => item.type === "cookie"))
  assert.ok(sessionRules.length >= 2)
  for (const rule of sessionRules) {
    assert.equal(rule.source, "/")
    assert.equal(rule.destination, "/criar")
    assert.equal(rule.permanent, false)
  }
  assert.equal(
    rules.some((rule) => rule.destination === "/"),
    false,
  )
})
