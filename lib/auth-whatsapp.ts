import { APIError, createAuthEndpoint } from "better-auth/api"
import { setSessionCookie } from "better-auth/cookies"
import type { BetterAuthPlugin } from "better-auth"
import { captureServer, identifyServer, posthogDistinctId, signupPlace } from "@/lib/analytics-server"
import { getSql } from "@/lib/db"
import { INVITE_COOKIE, recordInvite } from "@/lib/invites"
import { safeReturnPath } from "@/lib/return-path"
import { DEFAULT_NAME, PLACEHOLDER_EMAIL_DOMAIN, whatsappEntryEnabled } from "@/lib/whatsapp-entry"
import { hashLinkToken, isLinkToken, rewardInvite, WHATSAPP_LINK_COOKIE } from "@/lib/whatsapp-link"

/**
 * POST /api/auth/whatsapp/enter: o botão "Entrar" da página do link de um toque (app/(internas)/entrar/whatsapp).
 * O token vem do cookie que o GET /whatsapp/<token> gravou, então só o navegador que abriu o link entra. É POST para
 * a prévia de link do WhatsApp não gastar o token.
 */

export const LINK_EXPIRED = "LINK_EXPIRED"
export const ADULT_REQUIRED = "ADULT_REQUIRED"
export const ACCOUNT_EXISTS = "ACCOUNT_EXISTS"

type Link = { phone: string; loginRequest: string | null }
type Request_ = { stickerId: string | null; returnPath: string | null; inviteCode: string | null; anonId: string | null }

export function whatsappEntry() {
  return {
    id: "whatsapp-entry",
    endpoints: {
      enterWithWhatsapp: createAuthEndpoint("/whatsapp/enter", { method: "POST", requireHeaders: true }, async (ctx) => {
        const sql = getSql()
        if (!whatsappEntryEnabled() || !sql) throw new APIError("NOT_FOUND")
        const expired = () =>
          new APIError("BAD_REQUEST", { code: LINK_EXPIRED, message: "Esse link venceu ou já foi usado." })
        const token = ctx.getCookie(WHATSAPP_LINK_COOKIE)
        if (!token || !isLinkToken(token)) throw expired()
        const hash = hashLinkToken(token)
        // Consome antes de tudo: dois toques ao mesmo tempo não criam duas sessões.
        const claimed = await sql`
          UPDATE whatsapp_links l SET "usedAt" = NOW()
          WHERE l."tokenHash" = ${hash} AND l."usedAt" IS NULL AND l."expiresAt" > NOW()
            AND NOT EXISTS (
              SELECT 1 FROM login_requests r WHERE r."codeHash" = l."loginRequest" AND r."usedAt" IS NOT NULL
            )
          RETURNING l.phone, l."loginRequest"
        `
        const link = claimed[0] as Link | undefined
        if (!link) throw expired()
        const release = () => sql`UPDATE whatsapp_links SET "usedAt" = NULL WHERE "tokenHash" = ${hash}`

        let userId: string
        let isNew = false
        let request: Request_ | undefined
        try {
          if (link.loginRequest) {
            const rows = await sql`
              SELECT "stickerId", "returnPath", "inviteCode", "anonId"
              FROM login_requests WHERE "codeHash" = ${link.loginRequest}
            `
            request = rows[0] as Request_ | undefined
          }
          // Só número confirmado dá acesso: o celular só digitado num cadastro não prova nada.
          const findAccount = async () => {
            const rows = await sql`SELECT id FROM "user" WHERE "phoneVerified" AND phone = ${link.phone} LIMIT 1`
            return (rows[0]?.id as string | undefined) ?? null
          }
          let found = await findAccount()
          // Link avulso (oferta do bot) só cria conta. Entrar numa que já existe pede o código do site: senão, uma
          // mensagem do bot encaminhada a um amigo abriria a conta de quem encaminhou.
          if (found && !request) {
            throw new APIError("BAD_REQUEST", { code: ACCOUNT_EXISTS, message: "Esse número já tem conta. Entre pelo WhatsApp." })
          }
          if (!found) {
            // O pedido feito no site já marcou os 18 anos; o link avulso do bot marca na página do link.
            const adult = Boolean(request) || (ctx.body as { adult?: unknown } | undefined)?.adult === true
            if (!adult) {
              throw new APIError("BAD_REQUEST", { code: ADULT_REQUIRED, message: "Marque que você tem 18 anos ou mais." })
            }
            try {
              const created = await ctx.context.internalAdapter.createUser(
                {
                  name: DEFAULT_NAME,
                  email: `${crypto.randomUUID()}@${PLACEHOLDER_EMAIL_DOMAIN}`,
                  emailVerified: true,
                  phone: link.phone,
                  phoneVerified: true,
                },
                { method: "whatsapp" },
              )
              found = created.id
              isNew = true
              await sql`UPDATE "user" SET "adultoConfirmadoEm" = NOW() WHERE id = ${found}`
            } catch (error) {
              // Outro toque criou a conta deste número agora (índice único do celular confirmado).
              found = await findAccount()
              if (!found) throw error
            }
          }
          userId = found
        } catch (error) {
          await release()
          throw error
        }

        const user = await ctx.context.internalAdapter.findUserById(userId)
        if (!user) throw expired()
        const session = await ctx.context.internalAdapter.createSession(userId)
        await setSessionCookie(ctx, { session, user })
        ctx.setCookie(WHATSAPP_LINK_COOKIE, "", { path: "/", maxAge: 0 })

        await sql.transaction([
          sql`UPDATE whatsapp_links SET "usedBy" = ${userId} WHERE "tokenHash" = ${hash}`,
          sql`UPDATE login_requests SET "usedAt" = NOW() WHERE "codeHash" = ${link.loginRequest}`,
          sql`DELETE FROM phone_confirmations WHERE "userId" = ${userId}`,
          sql`
            UPDATE stickers SET "userId" = ${userId}, "claimHash" = NULL
            WHERE id = ${request?.stickerId ?? null} AND "userId" IS NULL
          `,
        ])

        const cookie = ctx.headers?.get("cookie")
        const anonId = request?.anonId ?? posthogDistinctId(cookie)
        await identifyServer(userId, anonId)
        if (isNew) {
          const invite = request?.inviteCode ?? ctx.getCookie(INVITE_COOKIE)
          if (invite) await recordInvite(userId, invite).catch(() => undefined)
          await rewardInvite(userId)
          // Pedido com figurinha: veio do toque em Receber (components/credits/create-quota.tsx).
          const lugar = request?.stickerId ? "envio" : signupPlace(cookie)
          await captureServer("cadastro_concluido", userId, {
            faixa_idade: "desconhecida",
            metodo: "whatsapp",
            lugar,
            $set: { metodo_cadastro: "whatsapp", whatsapp_confirmado: true },
            $set_once: { data_cadastro: new Date().toISOString() },
          })
          await captureServer("whatsapp_confirmado", userId, { via: "entrada", conta: "nova", lugar })
        } else {
          await captureServer("login_concluido", userId, { metodo: "whatsapp" })
        }
        return ctx.json({ returnTo: safeReturnPath(request?.returnPath), isNew })
      }),
    },
  } satisfies BetterAuthPlugin
}
