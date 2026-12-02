import { NextResponse } from "next/server"
import { getCurrentUser, type CurrentUser } from "@/lib/auth"
import { PackError } from "@/lib/packs"
import { clientKey, rateLimit } from "@/lib/rate-limit"
import { safeErrorMessage } from "@/lib/sanitize"

/** Comum às rotas /api/packs: exige sessão, limita escrita e traduz erros. */

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } })
}

export async function requireUser(
  request: Request,
  message = "Entre na sua conta para usar os pacotes.",
): Promise<CurrentUser | NextResponse> {
  const user = await getCurrentUser(request.headers)
  if (!user) return json({ error: message }, 401)
  return user
}

export function writeLimited(request: Request, user: CurrentUser) {
  const limit = rateLimit(`${clientKey(request, "packs")}:${user.id}`, 60, 60 * 1000)
  if (limit.ok) return null
  return NextResponse.json(
    { error: "Calma aí. Espera um pouco e tenta de novo." },
    { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
  )
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json()
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

export function packFailure(error: unknown, action: string) {
  if (error instanceof PackError) return json({ error: error.message }, error.status)
  console.error(`${action} failed`, safeErrorMessage(error))
  return json({ error: "Não deu certo agora. Tenta de novo daqui a pouco." }, 502)
}
