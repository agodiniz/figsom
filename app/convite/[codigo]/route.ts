import { NextResponse } from "next/server"
import { trackServer } from "@/lib/analytics-server"
import { INVITE_COOKIE, INVITE_COOKIE_MAX_AGE, inviterByCode, isInviteCode } from "@/lib/invites"

/**
 * Link de convite: guarda o código num cookie e leva ao cadastro, que volta para a Carteira (onde a pessoa confirma
 * o WhatsApp). Código que não existe leva ao cadastro do mesmo jeito, sem cookie. Abrir o link não conta como
 * conversão: só conta quando a pessoa convidada confirma o WhatsApp e recebe a primeira figurinha.
 */
export async function GET(request: Request, { params }: RouteContext<"/convite/[codigo]">) {
  const code = (await params).codigo.toUpperCase()
  // Location relativo: vale para qualquer host (o next dev responde como 0.0.0.0).
  const response = new NextResponse(null, {
    status: 303,
    headers: { Location: `/cadastro?convite=1&volta=${encodeURIComponent("/carteira")}`, "Cache-Control": "no-store" },
  })
  if (!isInviteCode(code)) return response

  const inviterId = await inviterByCode(code).catch(() => null)
  if (!inviterId) return response

  response.cookies.set(INVITE_COOKIE, code, {
    httpOnly: true,
    sameSite: "lax",
    secure: new URL(request.url).protocol === "https:" || process.env.NODE_ENV === "production",
    path: "/",
    maxAge: INVITE_COOKIE_MAX_AGE,
  })
  const visitor = posthogVisitor(request)
  trackServer("convite_aberto", visitor ?? `convite_${crypto.randomUUID()}`, {
    quem_convidou: inviterId,
    ...(visitor ? {} : { $process_person_profile: false }),
  })
  return response
}

/** Id anônimo do PostHog deste navegador, quando ele já passou pelo site: liga a abertura ao resto do funil. */
function posthogVisitor(request: Request): string | null {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY
  if (!key) return null
  const name = `ph_${key}_posthog=`
  const raw = (request.headers.get("cookie") ?? "")
    .split(/;\s*/)
    .find((part) => part.startsWith(name))
    ?.slice(name.length)
  if (!raw) return null
  try {
    const id = (JSON.parse(decodeURIComponent(raw)) as { distinct_id?: unknown }).distinct_id
    return typeof id === "string" && id.length <= 200 ? id : null
  } catch {
    return null
  }
}
