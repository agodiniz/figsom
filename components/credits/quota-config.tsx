"use client"

import { setQuotaConfig, type QuotaConfig as Config } from "@/lib/quota-config"

/** Passa ao navegador os limites e preços do servidor. Não desenha nada. */
export function QuotaConfig(config: Config) {
  setQuotaConfig(config)
  return null
}
