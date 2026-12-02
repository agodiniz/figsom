import { NextResponse } from "next/server"
import { CREDIT_PACKAGES } from "@/lib/credit-packages"
import { creditBalance, rechargeOffer } from "@/lib/credits"
import { json, requireUser } from "@/lib/pack-api"
import { creditFailure } from "@/lib/credit-api"
import { pixProvider } from "@/lib/pix"

/** GET: saldo de créditos do usuário, os pacotes à venda e, com saldo baixo, o pacote sugerido para recarregar. */
export async function GET(request: Request) {
  const user = await requireUser(request)
  if (user instanceof NextResponse) return user
  try {
    const balance = await creditBalance(user.id)
    const recharge = pixProvider() ? await rechargeOffer(user.id, balance).catch(() => null) : null
    return json({ balance, packages: CREDIT_PACKAGES, recharge })
  } catch (error) {
    return creditFailure(error, "credit balance")
  }
}
