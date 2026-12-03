import { NextResponse } from "next/server"
import { getCurrentUser, type CurrentUser } from "@/lib/auth"
import { PackError } from "@/lib/packs"
import { safeErrorMessage } from "@/lib/sanitize"
import { limitRequest } from "@/lib/shared-rate-limit"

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

/**
 * Pedido que muda dados: confere que veio deste site (defesa extra contra CSRF, além do cookie SameSite=Lax)
 * e limita por conta, valendo para todas as instâncias.
 */
export async function writeLimited(request: Request, user: CurrentUser) {
  return crossSite(request) ?? (await limitRequest(request, "packs", 60, 60 * 1000, { userId: user.id }))
}

/** 403 quando o navegador diz que o pedido veio de outro site. Sem os cabeçalhos (app, curl), passa. */
export function crossSite(request: Request) {
  const site = request.headers.get("sec-fetch-site")
  if (site && site !== "same-origin" && site !== "none") return json({ error: "Pedido de outro site." }, 403)
  const origin = request.headers.get("origin")
  if (origin && origin !== "null") {
    try {
      if (new URL(origin).host !== requestHost(request)) return json({ error: "Pedido de outro site." }, 403)
    } catch {
      return json({ error: "Pedido de outro site." }, 403)
    }
  }
  return null
}

/**
 * Host que o navegador pediu. Não vem de request.url: com `next dev -H 0.0.0.0` ela é "0.0.0.0:43123" e nunca
 * bate com a origem. Um site de fora não muda o Host do pedido que o navegador manda, então a defesa continua.
 */
function requestHost(request: Request) {
  const header = request.headers.get("x-forwarded-host") ?? request.headers.get("host")
  return header?.split(",")[0].trim().toLowerCase() || new URL(request.url).host
}

/** Corpo JSON. Outro Content-Type (como o text/plain de um formulário de outro site) conta como vazio. */
export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const type = request.headers.get("content-type") ?? ""
  if (!/^application\/json\b/i.test(type)) return {}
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
