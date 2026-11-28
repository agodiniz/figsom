import { readdirSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import pg from "pg"

loadEnv(join(dirname(fileURLToPath(import.meta.url)), "..", ".env"))

const url = process.env.DATABASE_URL?.trim()
if (!url) {
  console.error("Defina DATABASE_URL antes de rodar a migração.")
  process.exit(1)
}

const sqlDir = new URL("../sql/", import.meta.url)
const files = readdirSync(sqlDir).filter((name) => name.endsWith(".sql")).sort()
const client = new pg.Client({ connectionString: url })

try {
  await client.connect()
  for (const name of files) {
    await client.query(readFileSync(new URL(name, sqlDir), "utf8"))
    console.log(`${name} aplicado.`)
  }
  console.log("Tabela stickers pronta.")
} catch (error) {
  const message = error instanceof Error ? error.message : "falha desconhecida"
  console.error(message.replace(/postgres(?:ql)?:\/\/\S+/gi, "postgresql://redacted"))
  process.exitCode = 1
} finally {
  await client.end().catch(() => undefined)
}

function loadEnv(path) {
  let text = ""
  try {
    text = readFileSync(path, "utf8")
  } catch {
    return
  }
  for (const line of text.split("\n")) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#")) continue
    const eq = trimmed.indexOf("=")
    if (eq === -1) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (!process.env[key]) process.env[key] = value
  }
}
