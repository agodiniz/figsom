import assert from "node:assert/strict"
import test from "node:test"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { BOT_PROTECTED_AUTH_PATHS, BOT_PROTECTED_ROUTES } from "../lib/bot-routes.ts"
import { parseRemovalRequest } from "../lib/removal-request.ts"

const valid = {
  name: "Maria Souza",
  email: " Maria@Exemplo.com ",
  links: "FIG-123",
  reason: "direitos",
  details: "Esse vídeo é meu e não autorizei.",
  truthful: true,
}

test("pedido de remoção válido sai limpo", () => {
  const result = parseRemovalRequest(valid)
  assert.ok("request" in result)
  assert.equal(result.request.email, "maria@exemplo.com")
})

test("pedido de remoção recusa o que falta", () => {
  assert.ok("error" in parseRemovalRequest({ ...valid, email: "nao-e-email" }))
  assert.ok("error" in parseRemovalRequest({ ...valid, reason: "qualquer" }))
  assert.ok("error" in parseRemovalRequest({ ...valid, truthful: "true" }))
  assert.ok("error" in parseRemovalRequest({ ...valid, details: "curto" }))
})

test("pedido de remoção corta texto longo e caracteres de controle", () => {
  const result = parseRemovalRequest({ ...valid, name: "Ana\u0000 " + "x".repeat(500) })
  assert.ok("request" in result)
  assert.equal(result.request.name.length, 120)
  assert.ok(!result.request.name.includes("\u0000"))
})

test("rotas do BotID no login batem com as do Better Auth", () => {
  assert.deepEqual(BOT_PROTECTED_AUTH_PATHS, [
    "/sign-up/email",
    "/sign-in/email",
    "/request-password-reset",
    "/send-verification-email", "/whatsapp/enter",
  ])
  assert.ok(BOT_PROTECTED_ROUTES.some((route) => route.path === "/api/stickers" && route.method === "POST"))
})

test("toda rota que chama blockBots está no desafio do navegador", () => {
  const files = (readdirSync("app/api", { recursive: true }) as string[]).filter((file) => file.endsWith("route.ts"))
  const missing: string[] = []
  for (const file of files) {
    const source = readFileSync(join("app/api", file), "utf8")
    const path = "/api/" + file.replace(/\/?route\.ts$/, "").replace(/\[[^\]]+\]/g, "*")
    for (const call of source.matchAll(/blockBots\(/g)) {
      const before = source.slice(0, call.index)
      const method = [...before.matchAll(/export async function (\w+)/g)].at(-1)?.[1]
      if (!method) continue
      if (!BOT_PROTECTED_ROUTES.some((route) => route.path === path && route.method === method)) missing.push(`${method} ${path}`)
    }
  }
  assert.deepEqual(missing, [])
})
