import { randomUUID } from "node:crypto"
import { APIError, createAuthEndpoint } from "better-auth/api"
import type { BetterAuthPlugin } from "better-auth"
import { makeSignature } from "better-auth/crypto"
import { captureServer } from "@/lib/analytics-server"
import { APP_CODE_MINUTES, APP_CODE_PREFIX, appCodeIdentifier, appProof, challengeOf, newAppCode, sameText } from "@/lib/app-session"
import { getSql } from "@/lib/db"

/** Código de uma vez só para o app entrar nesta conta (POST /api/entrar/app). Fica na tabela `verification`. */
export async function createAppCode(userId: string, challenge: string): Promise<string | null> {
  const sql = getSql()
  if (!sql) return null
  const code = newAppCode()
  await sql.transaction([
    sql`DELETE FROM verification WHERE identifier LIKE ${`${APP_CODE_PREFIX}%`} AND "expiresAt" < NOW()`,
    sql`
      INSERT INTO verification (id, identifier, value, "expiresAt")
      VALUES (${randomUUID()}, ${appCodeIdentifier(code)}, ${JSON.stringify({ userId, challenge })},
              NOW() + make_interval(mins => ${APP_CODE_MINUTES}))
    `,
  ])
  return code
}

export function appEntry() {
  return {
    id: "app-entry",
    endpoints: {
      /**
       * POST /api/auth/app/enter { codigo, verificador }: o app troca o código pela sessão. Devolve o cookie no corpo,
       * porque o app guarda a sessão no cofre do aparelho, e a prova de lib/app-session.ts.
       */
      enterWithApp: createAuthEndpoint("/app/enter", { method: "POST" }, async (ctx) => {
        const refused = () => new APIError("BAD_REQUEST", { code: "APP_CODE_REFUSED", message: "Esse login venceu. Entre de novo." })
        const { codigo, verificador } = (ctx.body ?? {}) as { codigo?: unknown; verificador?: unknown }
        const sql = getSql()
        if (!sql || typeof codigo !== "string" || typeof verificador !== "string") throw refused()
        if (codigo.length > 100 || verificador.length < 43 || verificador.length > 128) throw refused()
        // Apaga ao ler: dois pedidos ao mesmo tempo não criam duas sessões, e verificador errado gasta o código.
        const rows = await sql`
          DELETE FROM verification WHERE identifier = ${appCodeIdentifier(codigo)} AND "expiresAt" > NOW() RETURNING value
        `
        if (!rows[0]) throw refused()
        const { userId, challenge } = JSON.parse(rows[0].value as string) as { userId: string; challenge: string }
        if (!sameText(challengeOf(verificador), challenge)) throw refused()
        const user = await ctx.context.internalAdapter.findUserById(userId)
        if (!user) throw refused()
        const session = await ctx.context.internalAdapter.createSession(userId)
        // Do mesmo jeito que o setSessionCookie assina: "nome=token.assinatura".
        const signed = `${session.token}.${await makeSignature(session.token, ctx.context.secret)}`
        const cookie = `${ctx.context.authCookies.sessionToken.name}=${encodeURIComponent(signed)}`
        await captureServer("login_concluido", userId, { metodo: "app" })
        return ctx.json({ cookie, prova: appProof(session.token, ctx.context.secret) })
      }),
    },
  } satisfies BetterAuthPlugin
}
