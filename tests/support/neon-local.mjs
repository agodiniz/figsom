/**
 * Só para teste local: faz o driver HTTP do Neon (getSql no site, neon() no bot) falar com um Postgres comum em
 * 127.0.0.1. Carregue com `node --import ./tests/support/neon-local.mjs` e DATABASE_URL apontando para 127.0.0.1 ou
 * localhost (no servidor do Next, use localhost: com 127.0.0.1 o endereço que o driver monta não é uma URL válida).
 * Sem efeito nenhum para qualquer outra DATABASE_URL.
 */
import { createRequire } from "node:module"

const url = process.env.DATABASE_URL ?? ""

if (/^postgres(?:ql)?:\/\/[^@/]*@(127\.0\.0\.1|localhost)[:/]/.test(url)) {
  const pg = createRequire(import.meta.url)("pg")
  const pool = new pg.Pool({ connectionString: url, max: 8, allowExitOnIdle: true })
  const raw = { getTypeParser: () => (value) => value }
  const realFetch = globalThis.fetch

  const run = async (client, { query, params }) => {
    const result = await client.query({ text: query, values: params, rowMode: "array", types: raw })
    return {
      command: result.command,
      rowCount: result.rowCount,
      fields: result.fields.map((field) => ({ name: field.name, dataTypeID: field.dataTypeID })),
      rows: result.rows,
    }
  }

  globalThis.fetch = async (input, init) => {
    const target = typeof input === "string" ? input : (input?.url ?? String(input))
    if (!/^https:\/\/(api\.0\.0\.1|localhost)\/sql/.test(target)) return realFetch(input, init)
    const body = JSON.parse(init.body)
    const client = await pool.connect()
    try {
      let payload
      if (body.queries) {
        await client.query("BEGIN")
        const results = []
        for (const item of body.queries) results.push(await run(client, item))
        await client.query("COMMIT")
        payload = { results }
      } else {
        payload = await run(client, body)
      }
      return Response.json(payload)
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined)
      return Response.json({ message: error.message, code: error.code }, { status: 400 })
    } finally {
      client.release()
    }
  }
}
