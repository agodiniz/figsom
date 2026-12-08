"use client"

import { setQuotaConfig } from "@/lib/quota-config"

/** Passa ao navegador as cotas grátis do servidor (FREE_GUEST_PER_DAY e a da conta). Não desenha nada. */
export function QuotaConfig({ guestPerDay, accountPerDay }: { guestPerDay: number; accountPerDay: number }) {
  setQuotaConfig({ guestPerDay, accountPerDay })
  return null
}
