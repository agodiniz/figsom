import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"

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
