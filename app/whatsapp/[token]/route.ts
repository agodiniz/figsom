import { NextResponse } from "next/server"
import { identifyServer, posthogVisitor, trackServer } from "@/lib/analytics-server"
import { botLinkDestination, sanitizeBotOrigin } from "@/lib/bot-attribution"
import { getCurrentUser } from "@/lib/auth"
import {
  confirmWithLink,
  isLinkToken,
  linkPhone,
  WHATSAPP_LINK_COOKIE,
  WHATSAPP_LINK_MINUTES,
} from "@/lib/whatsapp-link"

/**
 * Link de um toque que o bot manda (lib/whatsapp-link.ts).
 * - Com conta conectada: confirma o WhatsApp do link, se for o celular da conta, e vai para a compra (ou para a
 *   Carteira, quando o link é o convite do bot para criar a conta e liberar as grátis: origem conta_gratis).
 * - Sem conta conectada: guarda o token num cookie e abre o cadastro com o celular preenchido. A conta nasce com o
 *   WhatsApp confirmado (lib/auth.ts). Quem já tem conta entra pelo "Entrar" e volta para cá, já conectado.
 * Link vencido ou usado: segue para a compra ou o cadastro, como antes.
 * A query (origem, UTM) segue até o destino, para saber qual mensagem do bot trouxe a pessoa.
 */
export async function GET(request: Request, { params }: RouteContext<"/whatsapp/[token]">) {
  const { token } = await params
  const user = await getCurrentUser(request.headers)
  const store = botLinkDestination(new URL(request.url).searchParams.get("origem"))
  const returnTo = attributionReturn(request, token)

  if (user) {
    const confirmed = isLinkToken(token) ? await confirmWithLink(user.id, token).catch(() => false) : false
    if (confirmed) {
      await identifyServer(user.id, posthogVisitor(request))
      await trackServer("whatsapp_confirmado", user.id, { via: "link", conta: "existente" })
    }
    const response = redirect(store)
    response.cookies.delete(WHATSAPP_LINK_COOKIE)
    return response
  }

  const phone = isLinkToken(token) ? await linkPhone(token).catch(() => null) : null
  if (!phone) return redirect(`/cadastro?volta=${encodeURIComponent(store)}`)

  const response = redirect(`/cadastro?whatsapp=1&volta=${encodeURIComponent(returnTo)}`)
  response.cookies.set(WHATSAPP_LINK_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: new URL(request.url).protocol === "https:" || process.env.NODE_ENV === "production",
    path: "/",
    maxAge: WHATSAPP_LINK_MINUTES * 60,
  })
  return response
}

/** Volta para este mesmo link, com a origem e o UTM, sem repetir `de` (isso é da página de créditos). */
function attributionReturn(request: Request, token: string): string {
  const origem = sanitizeBotOrigin(new URL(request.url).searchParams.get("origem")) ?? "bot"
  const params = new URLSearchParams({
    origem,
    utm_source: "whatsapp",
    utm_medium: "bot",
    utm_campaign: origem,
  })
  return `/whatsapp/${token}?${params}`
}

/** Location relativo: vale para qualquer host. Sem cache: o token é de uma pessoa só. */
function redirect(location: string) {
  return new NextResponse(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store" } })
}
