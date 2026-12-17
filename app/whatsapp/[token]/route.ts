import { NextResponse } from "next/server"
import { identifyServer, posthogVisitor, trackServer } from "@/lib/analytics-server"
import { botLinkDestination, sanitizeBotOrigin } from "@/lib/bot-attribution"
import { getCurrentUser } from "@/lib/auth"
import { getSql } from "@/lib/db"
import { linkBelongsToAnother, linkEntry } from "@/lib/login-request"
import { safeReturnPath } from "@/lib/return-path"
import { whatsappEntryEnabled } from "@/lib/whatsapp-entry"
import {
  confirmWithLink,
  isLinkToken,
  linkPhone,
  WHATSAPP_LINK_COOKIE,
  WHATSAPP_LINK_MINUTES,
} from "@/lib/whatsapp-link"

/**
 * Link de um toque que o bot manda (lib/whatsapp-link.ts).
 * - Com conta conectada: confirma o WhatsApp do link, se for o celular da conta, e vai para o plano (ou para a
 *   Carteira, quando o link é o convite do bot para criar a conta e ter mais envios: origem conta_gratis).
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
  const entry = whatsappEntryEnabled()

  if (user) {
    // Link de entrada aberto por quem já está conectado: volta para onde o pedido saiu, não para a tela do plano.
    const fromEntry = entry && new URL(request.url).searchParams.get("origem") === "entrada"
    const destination = fromEntry
      ? (safeReturnPath((await linkEntry(token).catch(() => null))?.returnPath) ?? "/criar")
      : store
    // Conectado em outra conta e o número do link já é de uma terceira: a página pergunta antes de trocar (E4).
    if (entry && (await otherAccountOnly(user.id, token))) {
      return withLinkCookie(request, redirect("/entrar/whatsapp?outra=1"), token)
    }
    const confirmed = isLinkToken(token) ? await confirmWithLink(user.id, token).catch(() => false) : false
    if (confirmed) {
      await identifyServer(user.id, posthogVisitor(request))
      await trackServer("whatsapp_confirmado", user.id, { via: "link", conta: "existente", $set: { whatsapp_confirmado: true } })
    }
    const response = redirect(destination)
    response.cookies.delete(WHATSAPP_LINK_COOKIE)
    return response
  }

  const phone = isLinkToken(token) ? await linkPhone(token).catch(() => null) : null
  if (!phone) {
    if (entry) return redirect("/entrar/whatsapp?vencido=1")
    return redirect(`/cadastro?volta=${encodeURIComponent(store)}`)
  }

  // Com o cadastro pelo WhatsApp, o toque na página seguinte cria a conta ou entra, sem formulário.
  if (entry) {
    const origem = new URL(request.url).searchParams.get("origem")
    const query = new URLSearchParams(origem ? { origem } : {})
    return withLinkCookie(request, redirect(`/entrar/whatsapp?${query}`), token)
  }
  return withLinkCookie(request, redirect(`/cadastro?whatsapp=1&volta=${encodeURIComponent(returnTo)}`), token)
}

/** O link confirma o número na conta atual (lib/whatsapp-link.ts) ou é de outra conta? */
async function otherAccountOnly(userId: string, token: string) {
  try {
    const sql = getSql()
    const phone = await linkPhone(token)
    if (!sql || !phone) return false
    const rows = await sql`SELECT phone FROM "user" WHERE id = ${userId}`
    return rows[0]?.phone !== phone && (await linkBelongsToAnother(token, userId))
  } catch {
    return false
  }
}

function withLinkCookie(request: Request, response: NextResponse, token: string) {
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
    utm_source: "whatsapp_bot",
    utm_medium: "bot",
    utm_campaign: origem,
  })
  return `/whatsapp/${token}?${params}`
}

/** Location relativo: vale para qualquer host. Sem cache: o token é de uma pessoa só. */
function redirect(location: string) {
  return new NextResponse(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store" } })
}
