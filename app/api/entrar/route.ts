import { NextResponse } from "next/server"
import { posthogVisitor, trackServer } from "@/lib/analytics-server"
import { readPosthogId } from "@/lib/analytics-shared"
import { getCurrentUser } from "@/lib/auth"
import { readOrigem } from "@/lib/bot-attribution"
import { blockBots } from "@/lib/bot-check"
import { INVITE_COOKIE, isInviteCode } from "@/lib/invites"
import { createLoginRequest } from "@/lib/login-request"
import { crossSite, json, packFailure, readJson } from "@/lib/pack-api"
import { isUuid } from "@/lib/pack-rules"
import { safeReturnPath } from "@/lib/return-path"
import { limitRequest, sharedRateLimit } from "@/lib/shared-rate-limit"
import { normalizePhone, SIGN_UP_MESSAGES } from "@/lib/signup-rules"
import { whatsappEntryEnabled } from "@/lib/whatsapp-entry"

const TOO_MANY = "Você gerou muitos códigos. Espera um pouco e tenta de novo."

/** POST: cria o pedido de entrada e devolve o link do WhatsApp com a mensagem pronta. Não diz se o número tem conta. */
export async function POST(request: Request) {
  if (!whatsappEntryEnabled()) return json({ error: "Indisponível." }, 404)
  const blocked =
    crossSite(request) ??
    (await limitRequest(request, "login-code", 10, 60 * 60 * 1000, { message: TOO_MANY })) ??
    (await blockBots())
  if (blocked) return blocked
  if (await getCurrentUser(request.headers)) return json({ error: "Você já entrou. Recarrega a página." }, 409)

  const body = await readJson(request)
  const phone = normalizePhone(body.phone)
  if (!phone) return json({ error: SIGN_UP_MESSAGES.phone }, 400)
  if (body.adult !== true) return json({ error: SIGN_UP_MESSAGES.age }, 400)
  if (!(await sharedRateLimit(`login-code:phone:${phone}`, 6, 60 * 60 * 1000)).ok) return json({ error: TOO_MANY }, 429)

  const invite = readCookie(request, INVITE_COOKIE)
  // O navegador manda o id do PostHog no corpo: o cookie só existe para quem aceitou a medição.
  const visitor = readPosthogId(body.ph) ?? posthogVisitor(request)
  try {
    const created = await createLoginRequest({
      phone,
      returnPath: safeReturnPath(typeof body.returnTo === "string" ? body.returnTo : null),
      stickerId: typeof body.stickerId === "string" && isUuid(body.stickerId) ? body.stickerId : null,
      claim: typeof body.claim === "string" && body.claim.length <= 64 ? body.claim : null,
      inviteCode: isInviteCode(invite) ? invite : null,
      anonId: visitor,
    })
    await trackServer("whatsapp_codigo_enviado", visitor ?? `anon_${crypto.randomUUID()}`, {
      lugar: readOrigem(typeof body.lugar === "string" ? body.lugar : null),
      ...(visitor ? {} : { $process_person_profile: false }),
    })
    return json(created, 201)
  } catch (error) {
    return error instanceof NextResponse ? error : packFailure(error, "login request")
  }
}

function readCookie(request: Request, name: string) {
  const prefix = `${name}=`
  return (request.headers.get("cookie") ?? "")
    .split(/;\s*/)
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length)
}
