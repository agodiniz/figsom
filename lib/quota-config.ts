/**
 * Limites e preços que só o servidor conhece (lib/public-config.ts). O layout entrega ao navegador por <QuotaConfig>;
 * até lá valem os padrões.
 */
import type { Plan, PlanOption } from "@/lib/app-config"

export type QuotaConfig = { guestPerDay: number; accountPerDay: number; planos: Record<PlanOption, Plan> }

let current: QuotaConfig = {
  guestPerDay: 0,
  accountPerDay: 1,
  planos: { mensal: { valor: 990, dias: 30 }, trimestral: { valor: 1990, dias: 90 }, anual: { valor: 4990, dias: 365 } },
}

export function setQuotaConfig(config: QuotaConfig) {
  current = config
}

export function readQuotaConfig(): QuotaConfig {
  return current
}
