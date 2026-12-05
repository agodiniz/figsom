import { NextResponse } from "next/server"
import { INVITE_COOKIE, inviteCookieOptions, inviterByCode, isInviteCode, trackInviteOpened } from "@/lib/invites"

/**
 * Link de convite: guarda o código num cookie e leva ao cadastro. Sem `volta`, a conta nova abre em /criar
 * (a faixa do topo e o modal pedem para confirmar o WhatsApp em qualquer página). Código que não existe leva ao cadastro do mesmo jeito, sem cookie. Abrir o link não conta como
 * conversão: só conta quando a pessoa convidada confirma o WhatsApp e faz a primeira figurinha (pelo bot ou no site).
 */
export async function GET(request: Request, { params }: RouteContext<"/convite/[codigo]">) {
  const code = (await params).codigo.toUpperCase()
  // Location relativo: vale para qualquer host (o next dev responde como 0.0.0.0).
  const response = new NextResponse(null, {
    status: 303,
    headers: { Location: "/cadastro?convite=1", "Cache-Control": "no-store" },
  })
  if (!isInviteCode(code)) return response

  const inviterId = await inviterByCode(code).catch(() => null)
  if (!inviterId) return response

  response.cookies.set(INVITE_COOKIE, code, inviteCookieOptions(request))
  await trackInviteOpened(request, inviterId, "link")
  return response
}
