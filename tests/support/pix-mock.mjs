/**
 * Só para teste local: uma AbacatePay de mentira e nenhuma saída para a internet pelo fetch do servidor.
 * Use junto com neon-local.mjs. As cobranças ficam em PIX_MOCK_FILE; para "pagar" uma, troque o status para "PAID".
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs"

const file = process.env.PIX_MOCK_FILE

if (file) {
  const next = globalThis.fetch
  const read = () => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {})
  globalThis.fetch = async (input, init) => {
    const target = new URL(typeof input === "string" ? input : (input?.url ?? String(input)))
    if (target.hostname === "api.abacatepay.com") {
      const charges = read()
      if (target.pathname.endsWith("/transparents/create")) {
        const body = JSON.parse(init.body)
        const data = body.data ?? body
        const id = `pix_char_${crypto.randomUUID().replaceAll("-", "")}`
        charges[id] = { amount: data.amount, status: "PENDING" }
        writeFileSync(file, JSON.stringify(charges))
        const qr = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#eee"/><text x="40" y="105">QR de teste</text></svg>')
        return Response.json({
          success: true,
          error: null,
          data: { id, amount: data.amount, status: "PENDING", devMode: true, brCode: `00020126-TESTE-${id}`, brCodeBase64: qr, expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString() },
        })
      }
      const id = target.searchParams.get("id")
      const charge = charges[id]
      return Response.json({ success: Boolean(charge), error: charge ? null : "nao encontrado", data: charge ? { id, ...charge, devMode: true } : null })
    }
    if (["127.0.0.1", "localhost", "api.0.0.1", "[::1]"].includes(target.hostname)) return next(input, init)
    throw new Error(`teste local: saída bloqueada para ${target.hostname}`)
  }
}
