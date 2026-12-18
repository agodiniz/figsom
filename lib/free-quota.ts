/**
 * Envios grátis por dia, em texto. Os números vêm da configuração (lib/app-config.ts), a mesma que o bot lê.
 * Serve no navegador e no servidor.
 */
export type SendLimits = { semConta: number; comConta: number }

/** "5 envios grátis" / "1 envio grátis". */
export function freeSendsLabel(count: number) {
  return count === 1 ? "1 envio grátis" : `${count} envios grátis`
}

/** A regra em poucas palavras: "1 envio grátis por dia com conta", ou "1 envio por dia sem conta, 5 com conta". */
export function freeRuleLabel({ semConta, comConta }: SendLimits) {
  if (comConta === semConta) return `${freeSendsLabel(comConta)} por dia`
  // Sem conta não há envio (17/12): a conta é pedida na hora de enviar.
  if (semConta === 0) return `${freeSendsLabel(comConta)} por dia com conta`
  return `${semConta === 1 ? "1 envio" : `${semConta} envios`} grátis por dia sem conta, ${comConta} com conta`
}
