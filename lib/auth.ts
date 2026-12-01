import { betterAuth } from "better-auth"
import { APIError, createAuthMiddleware } from "better-auth/api"
import { nextCookies } from "better-auth/next-js"
import { headers } from "next/headers"
import { unstable_rethrow } from "next/navigation"
import { Pool } from "pg"
import { databaseUrl } from "@/lib/db"
import { safeErrorMessage } from "@/lib/sanitize"
import {
  normalizeAge,
  normalizeFullName,
  normalizePhone,
  SIGN_UP_MESSAGES,
  signUpProblem,
  USER_FIELDS,
} from "@/lib/signup-rules"

/**
 * Login por e-mail e senha com Better Auth, a mesma configuração do Comandas Digitais
 * (sem verificação de e-mail nem link mágico: este projeto não envia e-mail).
 * As tabelas ficam em sql/003_auth.sql; celular e idade, em sql/006_user_profile.sql.
 */

function invalid(field: keyof typeof SIGN_UP_MESSAGES) {
  return new APIError("BAD_REQUEST", { code: `INVALID_${field.toUpperCase()}`, message: SIGN_UP_MESSAGES[field] })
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
    database: new Pool({ connectionString: url, max: 3 }),
    baseURL: appUrl(),
    trustedOrigins: trustedOrigins(),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
    },
    user: { additionalFields: USER_FIELDS },
    hooks: {
      // O cadastro confere nome completo, celular, idade e força da senha antes de criar a conta.
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-up/email") return
        const problem = signUpProblem((ctx.body ?? {}) as Record<string, unknown>)
        if (problem) throw invalid(problem)
      }),
    },
    databaseHooks: {
      user: {
        create: {
          // Grava já normalizado: nome sem espaços sobrando, celular "55DDDNÚMERO".
          before: async (user) => ({
            data: {
              ...user,
              name: normalizeFullName(user.name) ?? user.name,
              phone: normalizePhone(user.phone) ?? user.phone,
              age: normalizeAge(user.age) ?? user.age,
            },
          }),
        },
        update: {
          before: async (user) => {
            const data = { ...user }
            if ("name" in user) {
              const name = normalizeFullName(user.name)
              if (!name) throw invalid("name")
              data.name = name
            }
            if ("phone" in user) {
              const phone = normalizePhone(user.phone)
              if (!phone) throw invalid("phone")
              data.phone = phone
            }
            if ("age" in user) {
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
    },
    rateLimit: {
      enabled: process.env.NODE_ENV === "production",
      window: 60,
      max: 30,
    },
    plugins: [nextCookies()],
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
