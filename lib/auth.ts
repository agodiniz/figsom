import { betterAuth } from "better-auth"
import { APIError, createAuthMiddleware } from "better-auth/api"
import { nextCookies } from "better-auth/next-js"
import { captcha } from "better-auth/plugins"
import { headers } from "next/headers"
import { connection } from "next/server"
import { unstable_rethrow } from "next/navigation"
import { Pool } from "pg"
import { botVerdict } from "@/lib/bot-check"
import { BOT_PROTECTED_AUTH_PATHS } from "@/lib/bot-routes"
import { databaseUrl } from "@/lib/db"
import { ageRange } from "@/lib/analytics-shared"
import { captureServer, identifyServer, posthogDistinctId, signupPlace } from "@/lib/analytics-server"
import { appEntry } from "@/lib/auth-app"
import { APP_PROOF_HEADER, appProof, sameText } from "@/lib/app-session"
import { whatsappEntry } from "@/lib/auth-whatsapp"
import { INVITE_COOKIE, recordInvite } from "@/lib/invites"
import { isPlaceholderEmail } from "@/lib/whatsapp-entry"
import { confirmWithLink, WHATSAPP_LINK_COOKIE } from "@/lib/whatsapp-link"
import { emailConfigured, sendResetPasswordEmail, sendVerificationEmail } from "@/lib/email"
import { safeErrorMessage } from "@/lib/sanitize"
import {
  normalizeAge,
  normalizeFullName,
  normalizePhone,
  passwordStrength,
  SIGN_UP_MESSAGES,
  signUpProblem,
  USER_FIELDS,
} from "@/lib/signup-rules"

/**
 * Login por e-mail e senha com Better Auth. Com envio de e-mail configurado (lib/email.ts), o cadastro pede
 * confirmação do e-mail e "Esqueci a senha" funciona; sem ele, o login segue como antes.
 * As tabelas ficam em sql/003_auth.sql; celular e idade, em sql/006_user_profile.sql; o limite de
 * tentativas, em sql/015_rate_limits.sql (no banco, para valer entre as instâncias da Vercel).
 */

function invalid(field: keyof typeof SIGN_UP_MESSAGES) {
  return new APIError("BAD_REQUEST", { code: `INVALID_${field.toUpperCase()}`, message: SIGN_UP_MESSAGES[field] })
}

/**
 * O pg já trata `sslmode=require` (e prefer, verify-ca) como verify-full, mas avisa a cada conexão que isso vai mudar
 * na próxima versão. Pedimos verify-full de uma vez: o mesmo comportamento de hoje, sem o aviso, e sem afrouxar quando
 * o pg mudar. A URL do Neon (getSql) não passa por aqui.
 */
function pgConnectionString(url: string) {
  return url.replace(/([?&])sslmode=(prefer|require|verify-ca)(?=&|$)/, "$1sslmode=verify-full")
}

function appUrl() {
  const configured = process.env.BETTER_AUTH_URL?.trim()
  if (configured) return configured
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  return undefined
}

function trustedOrigins(): string[] {
  const configured = (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
  const base = appUrl()
  const preview = process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []
  const origins = [...(base ? [base] : []), ...preview, ...configured]
  if (process.env.NODE_ENV === "production") return origins
  const lan = (process.env.DEV_ORIGINS ?? "")
    .split(",")
    .map((host) => host.trim())
    .filter(Boolean)
    .map((host) => `http://${host}:43123`)
  return [...origins, "http://localhost:43123", "http://127.0.0.1:43123", ...lan]
}

function createAuth(url: string) {
  return betterAuth({
    database: new Pool({ connectionString: pgConnectionString(url), max: 3 }),
    baseURL: appUrl(),
    trustedOrigins: trustedOrigins(),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      // Sem e-mail configurado não há como confirmar: aí o login não pode exigir.
      requireEmailVerification: emailConfigured(),
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 60 * 60,
      // Erro no envio não aparece para quem pediu: não dá para descobrir quais e-mails têm conta.
      sendResetPassword: async ({ user, url }) => {
        await sendResetPasswordEmail(user, url).catch(() => undefined)
      },
    },
    emailVerification: {
      sendOnSignUp: emailConfigured(),
      sendOnSignIn: emailConfigured(),
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60,
      sendVerificationEmail: async ({ user, url }) => {
        await sendVerificationEmail(user, url).catch(() => undefined)
      },
      afterEmailVerification: async (user, request) => {
        await identifyServer(user.id, posthogDistinctId(request?.headers.get("cookie")))
        await captureServer("email_confirmado", user.id)
      },
    },
    user: { additionalFields: USER_FIELDS },
    hooks: {
      // O cadastro confere nome completo, celular, idade e força da senha antes de criar a conta;
      // a nova senha do "Esqueci a senha" passa pela mesma régua.
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/sign-up/email") {
          const problem = signUpProblem((ctx.body ?? {}) as Record<string, unknown>)
          if (problem) throw invalid(problem)
        }
        if (ctx.path === "/reset-password" || ctx.path === "/change-password") {
          const password = (ctx.body as { newPassword?: unknown } | undefined)?.newPassword
          if (typeof password !== "string" || !passwordStrength(password).acceptable) throw invalid("password")
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-in/email") return
        const userId = ctx.context.newSession?.user.id
        if (!userId) return
        await identifyServer(userId, posthogDistinctId(ctx.headers?.get("cookie")))
        await captureServer("login_concluido", userId)
      }),
    },
    databaseHooks: {
      user: {
        create: {
          // Grava já normalizado: nome sem espaços sobrando, celular "55DDDNÚMERO". Sem foto: o site não tem tela de
          // foto, e o Better Auth aceitaria qualquer texto (uma data: URL de vários MB, uma imagem sem moderação).
          before: async (user) => ({
            data: {
              ...user,
              name: normalizeFullName(user.name) ?? user.name,
              phone: normalizePhone(user.phone) ?? user.phone,
              age: normalizeAge(user.age) ?? user.age,
              image: null,
            },
          }),
          // Veio pelo link de convite (cookie de /convite/<código>): liga a conta nova a quem convidou. O convite só
          // vira depois, no bot. Falha aqui nunca derruba o cadastro.
          after: async (user, ctx) => {
            // Conta criada pelo WhatsApp: convite e eventos ficam em lib/auth-whatsapp.ts, que sabe de onde veio.
            if (isPlaceholderEmail(user.email)) return
            const requestHeaders = ctx?.headers ?? ctx?.request?.headers
            const age = typeof user.age === "number" ? user.age : Number(user.age)
            await identifyServer(user.id, posthogDistinctId(requestHeaders?.get("cookie")))
            const lugar = signupPlace(requestHeaders?.get("cookie"))
            await captureServer("cadastro_concluido", user.id, {
              faixa_idade: Number.isFinite(age) ? ageRange(age) : "desconhecida",
              metodo: "email",
              lugar,
              $set: { metodo_cadastro: "email", whatsapp_confirmado: false },
              $set_once: { data_cadastro: new Date().toISOString() },
            })
            const code = readCookie(requestHeaders, INVITE_COOKIE)
            if (code) await recordInvite(user.id, code).catch(() => undefined)
            // Veio pelo link de um toque do bot (/whatsapp/<token>): a conta já nasce com o WhatsApp confirmado, se o
            // celular do cadastro for o do link.
            const token = readCookie(requestHeaders, WHATSAPP_LINK_COOKIE)
            if (token && (await confirmWithLink(user.id, token).catch(() => false))) {
              await identifyServer(user.id, posthogDistinctId(requestHeaders?.get("cookie")))
              await captureServer("whatsapp_confirmado", user.id, {
                via: "link",
                conta: "nova",
                lugar,
                $set: { whatsapp_confirmado: true },
              })
            }
          },
        },
        update: {
          before: async (user) => {
            const data = { ...user }
            // O /update-user sempre repassa name e image, mesmo quando vêm undefined (só o celular mudou): conferir
            // pelo valor, não pela chave, senão salvar o celular dava "Escreva seu nome e sobrenome".
            if (user.name === undefined) delete data.name
            if (user.image === undefined) delete data.image
            // Foto não muda pelo /update-user (ver o create acima).
            if (user.image !== undefined) data.image = null
            if (user.name !== undefined) {
              const name = normalizeFullName(user.name)
              if (!name) throw invalid("name")
              data.name = name
            }
            if (user.phone !== undefined) {
              const phone = normalizePhone(user.phone)
              if (!phone) throw invalid("phone")
              data.phone = phone
              // Número novo precisa ser confirmado de novo pelo WhatsApp.
              data.phoneVerified = false
            }
            if (user.age !== undefined) {
              const age = normalizeAge(user.age)
              if (age === null) throw invalid("age")
              data.age = age
            }
            return { data }
          },
        },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
      // A sessão confere o banco no máximo a cada 5 minutos; no meio tempo vale o cookie assinado. Antes, toda página
      // de quem está logado lia a tabela session. Sair da conta em outro aparelho leva até 5 minutos para valer aqui.
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    rateLimit: {
      enabled: process.env.NODE_ENV === "production",
      window: 60,
      max: 30,
      // Na memória, cada instância da Vercel contava sozinha e a força bruta de senha passava.
      storage: "database",
      customRules: {
        "/sign-in/email": { window: 10 * 60, max: 10 },
        "/sign-up/email": { window: 60 * 60, max: 5 },
        "/request-password-reset": { window: 60 * 60, max: 5 },
        "/reset-password": { window: 10 * 60, max: 10 },
        "/send-verification-email": { window: 60 * 60, max: 5 },
        "/app/enter": { window: 10 * 60, max: 20 },
        "/whatsapp/enter": { window: 10 * 60, max: 10 },
        "/whatsapp/handoff": { window: 10 * 60, max: 20 },
        // Só lê a sessão e roda em toda página (useSession), até para quem não tem conta: com o limite no banco, cada
        // visita gravava uma linha em rateLimit e o Neon não dormia. Não há o que chutar aqui.
        "/get-session": false,
      },
    },
    advanced: {
      // Na Vercel o IP do cliente vem em x-real-ip (o x-forwarded-for pode trazer mais de um salto).
      ipAddress: { ipAddressHeaders: ["x-real-ip", "x-forwarded-for"] },
    },
    plugins: [
      // Robô não cria conta, não chuta senha e não dispara e-mail (Vercel BotID, lib/bot-check.ts).
      captcha({
        provider: "vercel-botid",
        endpoints: BOT_PROTECTED_AUTH_PATHS,
        checkBotId: async () => ({ isBot: (await botVerdict()).isBot }),
      }),
      whatsappEntry(),
      appEntry(),
      // Por último: grava os cookies que os outros plugins definirem.
      nextCookies(),
    ],
  })
}

type Auth = ReturnType<typeof createAuth>

let instance: Auth | null = null

/** Null quando o banco não está configurado: o login fica desligado e o resto do site funciona. */
export function getAuth(): Auth | null {
  if (instance) return instance
  const url = databaseUrl()
  if (!url) return null
  instance = createAuth(url)
  return instance
}

export type CurrentUser = { id: string; name: string; email: string }

/** Usuário da sessão atual, ou null. Lê cookies: chame dentro de um <Suspense> ou numa rota. */
export async function getCurrentUser(requestHeaders?: Headers): Promise<CurrentUser | null> {
  const auth = getAuth()
  if (!auth) return null
  try {
    // Nas páginas, a sessão é do pedido: o Better Auth confere a validade com new Date(), que o Next só aceita depois
    // de connection() (senão acusa "blocking route" ao prerenderizar). Nas rotas, os headers já vêm do pedido.
    if (!requestHeaders) await connection()
    const session = await auth.api.getSession({ headers: requestHeaders ?? (await headers()) })
    if (!session) return null
    return { id: session.user.id, name: session.user.name, email: session.user.email }
  } catch (error) {
    // Deixa o Next interromper a renderização (prerender, redirect) normalmente.
    unstable_rethrow(error)
    console.error("getCurrentUser failed", safeErrorMessage(error))
    return null
  }
}

/**
 * O pedido vem de uma sessão criada pelo login do app (lib/auth-app.ts), que já passou pelo BotID ao entrar. O app não
 * resolve o desafio do navegador; aqui a prova assinada fica no lugar dele. Continuam os limites por conta.
 */
export async function isAppSession(request: Request): Promise<boolean> {
  const proof = request.headers.get(APP_PROOF_HEADER)
  const auth = getAuth()
  if (!proof || !auth) return false
  try {
    const current = await auth.api.getSession({ headers: request.headers })
    return Boolean(current) && sameText(proof, appProof(current!.session.token, (await auth.$context).secret))
  } catch (error) {
    console.error("isAppSession failed", safeErrorMessage(error))
    return false
  }
}

function readCookie(requestHeaders: Headers | undefined, name: string) {
  const prefix = `${name}=`
  const raw = (requestHeaders?.get("cookie") ?? "")
    .split(/;\s*/)
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length)
  return raw ? decodeURIComponent(raw) : null
}
