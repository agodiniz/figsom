/**
 * Todos os modelos de e-mail (lib/email.ts): confirmação, nova senha e o aviso do bot nas duas versões.
 *
 *   npx tsx --env-file=.env.local scripts/email-modelos.ts --previa=pasta    # grava cada modelo em HTML
 *   npx tsx --env-file=.env.local scripts/email-modelos.ts --teste=a@b.com   # manda todos para a@b.com, com [Teste]
 *
 * Os links de confirmação e de senha do teste são de exemplo e não funcionam.
 * Site: --site=https://... (padrão BETTER_AUTH_URL ou figurinhascomaudio.vercel.app).
 */
import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { botBackEmail, resetPasswordEmail, sendTemplateSamples, verificationEmail } from "../lib/email"

const args = process.argv.slice(2)
const option = (name: string) => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3)
const site = (option("site") || process.env.BETTER_AUTH_URL || "https://figurinhascomaudio.vercel.app").replace(/\/+$/, "")
const previewDir = option("previa")
const testTo = option("teste")

async function main() {
  if (previewDir) {
    const user = { name: "Maria" }
    const files = {
      "confirmar-email": verificationEmail(user, `${site}/api/auth/verify-email?token=exemplo`),
      "nova-senha": resetPasswordEmail(user, `${site}/redefinir-senha?token=exemplo`),
      "bot-voltou-ativar": botBackEmail(user, { siteUrl: site, needsActivation: true }),
      "bot-voltou-ativado": botBackEmail(user, { siteUrl: site, needsActivation: false }),
    }
    for (const [name, email] of Object.entries(files)) {
      const file = join(previewDir, `${name}.html`)
      writeFileSync(file, email.html)
      console.log(`${file}  (${email.subject})`)
    }
    return
  }
  if (testTo) {
    const sent = await sendTemplateSamples(testTo, site)
    console.log(`${sent} modelos enviados para ${testTo}.`)
    return
  }
  console.log("Use --previa=pasta ou --teste=email.")
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
