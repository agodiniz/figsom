import { NextResponse } from "next/server"
import { creditBalance, freeToday } from "@/lib/credits"
import { json, requireUser } from "@/lib/pack-api"
import { creditFailure } from "@/lib/credit-api"
import { planStatus } from "@/lib/plan"

/**
 * GET: o que o selo do topo e o editor mostram: saldo de créditos antigos, envios de hoje e o plano. `verified` e
 * `unlock` dizem se vale oferecer a confirmação do WhatsApp.
 */
export async function GET(request: Request) {
  const user = await requireUser(request)
  if (user instanceof NextResponse) return user
  try {
    const [balance, free, plan] = await Promise.all([
      creditBalance(user.id),
      freeToday(user.id).catch(() => null),
      planStatus(user.id),
    ])
    return json({
      balance,
      free: free ? { left: free.left, perDay: free.perDay, verified: free.verified, unlock: free.unlock } : null,
      plan: { active: plan.active, until: plan.until },
    })
  } catch (error) {
    return creditFailure(error, "credit balance")
  }
}
