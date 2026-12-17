import { NextResponse } from "next/server"
import { CREDIT_PACKAGES } from "@/lib/credit-packages"
import { creditBalance, freeToday, rechargeOffer } from "@/lib/credits"
import { json, requireUser } from "@/lib/pack-api"
import { creditFailure } from "@/lib/credit-api"
import { pixProvider } from "@/lib/pix"
import { planStatus } from "@/lib/plan"

/**
 * GET: saldo de créditos do usuário, as grátis de hoje (o selo do topo mostra "2 de 3" quando o saldo zera; o editor
 * usa `verified` e `unlock` para escolher entre ativar o WhatsApp e comprar), os pacotes à venda e, com saldo baixo, o
 * pacote sugerido para recarregar.
 */
export async function GET(request: Request) {
  const user = await requireUser(request)
  if (user instanceof NextResponse) return user
  try {
    const balance = await creditBalance(user.id)
    const [recharge, free, plan] = await Promise.all([
      pixProvider() ? rechargeOffer(user.id, balance).catch(() => null) : null,
      freeToday(user.id).catch(() => null),
      planStatus(user.id),
    ])
    return json({
      balance,
      free: free ? { left: free.left, perDay: free.perDay, verified: free.verified, unlock: free.unlock } : null,
      packages: CREDIT_PACKAGES,
      recharge,
      // Só quem assinou o plano antes de ele sair da venda.
      plan: { active: plan.active, until: plan.until },
    })
  } catch (error) {
    return creditFailure(error, "credit balance")
  }
}
