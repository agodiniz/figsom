/**
 * Convite único para ativar o perfil, com as novidades da nova versão (lib/profile-invite.ts).
 *
 *   npx tsx --env-file=.env scripts/convite-perfil-email.ts                 # só mostra quem receberia
 *   npx tsx --env-file=.env scripts/convite-perfil-email.ts --enviar        # manda de verdade
 *
 * Manda daqui só com SMTP_USER/SMTP_PASSWORD (ou Resend) no .env. Na Vercel essas variáveis são "sensíveis" e não
 * descem para o computador (o envio de dezembro/2026 saiu por uma rota temporária, já removida: commit 15620df).
 * Site: --site=https://... (padrão BETTER_AUTH_URL ou figurinhascomaudio.vercel.app).
 */
import { getSql } from "../lib/db"
import { maskEmail, pendingProfileInvites, sendProfileInvites } from "../lib/profile-invite"

const args = process.argv.slice(2)
const send = args.includes("--enviar")
const site = (
  args.find((arg) => arg.startsWith("--site="))?.slice("--site=".length) ||
  process.env.BETTER_AUTH_URL ||
  "https://figurinhascomaudio.vercel.app"
).replace(/\/+$/, "")

async function main() {
  const sql = getSql()
  if (!sql) throw new Error("Sem DATABASE_URL.")
  if (!/^https:\/\//.test(site)) throw new Error(`Site sem https: ${site}. Use --site=https://...`)
  console.log(`Site: ${site}`)

  if (!send) {
    const users = await pendingProfileInvites(sql)
    console.log(`${users.length} a receber.`)
    for (const user of users) console.log(`  ${maskEmail(user.email)}`)
    console.log("Nada enviado. Use --enviar para mandar.")
    return
  }

  const results = await sendProfileInvites(sql, site, Infinity)
  for (const result of results) console.log(`  ${result.ok ? "ok    " : "falhou"} ${result.email}${result.error ? `: ${result.error}` : ""}`)
  console.log(`${results.filter((result) => result.ok).length} de ${results.length} enviados.`)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
