/**
 * E-mail único "o bot voltou" para quem tem conta com e-mail confirmado (lib/email.ts, botBackEmail), sem escrever o
 * número. Quem ainda não ativou o WhatsApp fica sabendo que já dá para tentar de novo; quem ativou, que nada muda.
 *
 *   npx tsx --env-file=.env.local scripts/bot-voltou-email.ts                 # só mostra quem receberia
 *   npx tsx --env-file=.env.local scripts/bot-voltou-email.ts --enviar        # manda de verdade
 *
 * Prévia e teste dos modelos (este e os outros): scripts/email-modelos.ts.
 *
 * Cada conta recebe uma vez: o envio fica em bot_notices (bucket abaixo, hash do id da conta), então rodar de novo
 * manda só para quem faltou. Com o bot fora do ar (bot_numbers), nada sai.
 * Site: --site=https://... (padrão BETTER_AUTH_URL ou figurinhascomaudio.vercel.app).
 */
import { createHash } from "node:crypto"
import { BOT_BACK_KEY } from "../lib/bot-back"
import { botHealth } from "../lib/bot-health"
import { getSql } from "../lib/db"
import { sendBotBackEmail } from "../lib/email"

const BUCKET = `email:${BOT_BACK_KEY}`
/** Uma mensagem a cada 2 segundos: o Gmail desconfia de rajada. */
const PAUSE_MS = 2000

const args = process.argv.slice(2)
const send = args.includes("--enviar")
const site = (
  args.find((arg) => arg.startsWith("--site="))?.slice("--site=".length) ||
  process.env.BETTER_AUTH_URL ||
  "https://figurinhascomaudio.vercel.app"
).replace(/\/+$/, "")

type Row = { id: string; name: string; email: string; phoneVerified: boolean }

const hashId = (id: string) => createHash("sha256").update(id).digest("hex")
const mask = (email: string) => email.replace(/^(.).*?(.)?@/, (_, a, b = "") => `${a}***${b}@`)

async function main() {
  const sql = getSql()
  if (!sql) throw new Error("Sem DATABASE_URL.")
  const { online } = await botHealth()
  if (!online) throw new Error("O bot não está no ar agora: o e-mail mandaria para um número parado.")

  console.log(`Bot no ar · site: ${site}`)

  const users = (await sql`
    SELECT u.id, u.name, u.email, u."phoneVerified"
    FROM "user" u
    WHERE u."emailVerified"
      -- Contas de teste: o e-mail voltaria e pesa contra o remetente.
      AND u.email !~* '@(example|test)\.[a-z.]+$'
      AND u.email NOT LIKE '%@whatsapp.invalid'
      AND NOT EXISTS (SELECT 1 FROM bot_notices n WHERE n.bucket = ${BUCKET} AND n."keyHash" = encode(sha256(convert_to(u.id, 'UTF8')), 'hex'))
    ORDER BY u."createdAt"
  `) as Row[]
  const activate = users.filter((user) => !user.phoneVerified).length
  console.log(`${users.length} a receber: ${activate} para ativar, ${users.length - activate} já ativados.`)

  if (!send) {
    for (const user of users) console.log(`  ${user.phoneVerified ? "ativado " : "ativar  "} ${mask(user.email)}`)
    console.log("Nada enviado. Use --enviar para mandar.")
    return
  }

  let sent = 0
  for (const user of users) {
    try {
      await sendBotBackEmail(user, { siteUrl: site, needsActivation: !user.phoneVerified })
      await sql`INSERT INTO bot_notices (bucket, "keyHash") VALUES (${BUCKET}, ${hashId(user.id)}) ON CONFLICT DO NOTHING`
      sent++
      console.log(`  ok    ${mask(user.email)}`)
    } catch (error) {
      console.log(`  falhou ${mask(user.email)}: ${error instanceof Error ? error.message : String(error)}`)
    }
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS))
  }
  console.log(`${sent} de ${users.length} enviados.`)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
