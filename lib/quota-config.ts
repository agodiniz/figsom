/**
 * Cotas grátis por dia, que só o servidor conhece (lib/free-quota.ts lê o ambiente). O layout as entrega ao navegador
 * por <QuotaConfig>; até lá valem os padrões de lib/free-quota.ts.
 */
export type QuotaConfig = { guestPerDay: number; accountPerDay: number }

let current: QuotaConfig = { guestPerDay: 1, accountPerDay: 5 }

export function setQuotaConfig(config: QuotaConfig) {
  current = config
}

export function readQuotaConfig(): QuotaConfig {
  return current
}
