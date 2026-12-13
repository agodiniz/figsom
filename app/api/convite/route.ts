import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth"
import { appConfig } from "@/lib/app-config"
import { json, requireUser } from "@/lib/pack-api"
import { safeErrorMessage } from "@/lib/sanitize"
import { limitRequest } from "@/lib/shared-rate-limit"
import { ensureInviteCode, INVITE_COOKIE, inviteCookieOptions, inviterByCode, isInviteCode, trackInviteOpened } from "@/lib/invites"

/**
 * GET: o código de convite da conta, para pôr no link das figurinhas que ela compartilha (?c=<código>), e quanto o
 * convite dá. Com o convite desligado (convite_creditos = 0), o código vem null e o site não oferece convite.
 */
export async function GET(request: Request) {
  const user = await requireUser(request, "Entre na sua conta para convidar.")
  if (user instanceof NextResponse) return user
  try {
    const { convite, envios } = await appConfig()
    if (convite.creditos <= 0) return json({ code: null })
    const code = await ensureInviteCode(user.id)
    return json(code ? { code, credits: convite.creditos, accountPerDay: envios.comConta } : { code: null })
  } catch (error) {
    console.error("invite code failed", safeErrorMessage(error))
    return json({ code: null })
  }
}

/**
 * POST { code }: alguém abriu uma figurinha compartilhada com o código de quem compartilhou. Guarda o código no mesmo
 * cookie do link /convite/<código>, e o cadastro liga a conta nova a quem convidou. Quem já tem conta não muda nada.
 */
export async function POST(request: Request) {
  const limited = await limitRequest(request, "invite-open", 20, 10 * 60 * 1000)
  if (limited) return limited
  const body = (await request.json().catch(() => null)) as { code?: unknown } | null
  const code = typeof body?.code === "string" ? body.code.toUpperCase() : null
  if (!isInviteCode(code)) return json({ ok: false }, 400)
  if (await getCurrentUser(request.headers)) return json({ ok: false })

  const inviterId = await inviterByCode(code).catch(() => null)
  if (!inviterId) return json({ ok: false })

  const response = json({ ok: true })
  response.cookies.set(INVITE_COOKIE, code, inviteCookieOptions(request))
  await trackInviteOpened(request, inviterId, "figurinha")
  return response
}
