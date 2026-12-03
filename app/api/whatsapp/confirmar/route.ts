import { NextResponse } from "next/server"
import { crossSite, json, packFailure, requireUser } from "@/lib/pack-api"
import { phoneStatus, startPhoneConfirmation } from "@/lib/phone-confirmation"
import { displayPhone } from "@/lib/phone-code"
import { limitRequest } from "@/lib/shared-rate-limit"

const LOGIN = "Entre na sua conta para confirmar o WhatsApp."

/** GET: celular da conta e se já foi confirmado. A tela consulta enquanto espera o bot confirmar. */
export async function GET(request: Request) {
  const user = await requireUser(request, LOGIN)
  if (user instanceof NextResponse) return user
  const limited = await limitRequest(request, "phone-status", 40, 60 * 1000, { userId: user.id })
  if (limited) return limited
  try {
    const status = await phoneStatus(user.id)
    return json({ phone: displayPhone(status.phone), verified: status.verified })
  } catch (error) {
    return packFailure(error, "phone status")
  }
}

/** POST: gera um código novo e devolve o link do WhatsApp com a mensagem pronta para o bot. */
export async function POST(request: Request) {
  const user = await requireUser(request, LOGIN)
  if (user instanceof NextResponse) return user
  const limited =
    crossSite(request) ??
    (await limitRequest(request, "phone-code", 6, 60 * 60 * 1000, {
      userId: user.id,
      message: "Você gerou muitos códigos. Espera um pouco e tenta de novo.",
    }))
  if (limited) return limited
  try {
    const status = await phoneStatus(user.id)
    if (!status.phone) return json({ error: "Cadastre um celular na conta primeiro." }, 400)
    return json(await startPhoneConfirmation(user.id), 201)
  } catch (error) {
    return packFailure(error, "phone code")
  }
}
