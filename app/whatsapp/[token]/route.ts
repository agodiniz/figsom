import { NextResponse } from "next/server"
import { trackServer } from "@/lib/analytics-server"
import { getCurrentUser } from "@/lib/auth"
import {
  confirmWithLink,
  isLinkToken,
  linkPhone,
  WHATSAPP_LINK_COOKIE,
  WHATSAPP_LINK_MINUTES,
} from "@/lib/whatsapp-link"

const STORE = "/creditos?de=bot"

/**
 * Link de um toque que o bot manda (lib/whatsapp-link.ts).
 * - Com conta conectada: confirma o WhatsApp do link, se for o celular da conta, e vai para a compra.
 * - Sem conta conectada: guarda o token num cookie e abre o cadastro com o celular preenchido. A conta nasce com o
 *   WhatsApp confirmado (lib/auth.ts). Quem já tem conta entra pelo "Entrar" e volta para cá, já conectado.
 * Link vencido ou usado: segue para a compra ou o cadastro, como antes.
 */
export async function GET(request: Request, { params }: RouteContext<"/whatsapp/[token]">) {
  const { token } = await params
  const user = await getCurrentUser(request.headers)

  if (user) {
    const confirmed = isLinkToken(token) ? await confirmWithLink(user.id, token).catch(() => false) : false
    if (confirmed) trackServer("whatsapp_confirmado", user.id, { via: "link", conta: "existente" })
    const response = redirect(STORE)
    response.cookies.delete(WHATSAPP_LINK_COOKIE)
    return response
  }

  const phone = isLinkToken(token) ? await linkPhone(token).catch(() => null) : null
  if (!phone) return redirect(`/cadastro?volta=${encodeURIComponent(STORE)}`)

  const response = redirect(`/cadastro?whatsapp=1&volta=${encodeURIComponent(`/whatsapp/${token}`)}`)
  response.cookies.set(WHATSAPP_LINK_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: new URL(request.url).protocol === "https:" || process.env.NODE_ENV === "production",
    path: "/",
    maxAge: WHATSAPP_LINK_MINUTES * 60,
  })
  return response
}

/** Location relativo: vale para qualquer host. Sem cache: o token é de uma pessoa só. */
function redirect(location: string) {
  return new NextResponse(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store" } })
}
