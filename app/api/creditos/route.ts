import { NextResponse } from "next/server"
import { CREDIT_PACKAGES } from "@/lib/credit-packages"
import { creditBalance } from "@/lib/credits"
import { json, requireUser } from "@/lib/pack-api"
import { creditFailure } from "@/lib/credit-api"

/** GET: saldo de créditos do usuário e os pacotes à venda. */
export async function GET(request: Request) {
  const user = await requireUser(request)
  if (user instanceof NextResponse) return user
  try {
    return json({ balance: await creditBalance(user.id), packages: CREDIT_PACKAGES })
  } catch (error) {
    return creditFailure(error, "credit balance")
  }
}
