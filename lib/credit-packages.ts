/**
 * Pacotes de créditos que já foram vendidos. Nenhum está à venda (agora é o Plano Ilimitado, lib/plan.ts): a lista
 * existe para mostrar o nome de um Pix antigo que ainda esteja em andamento.
 */
export type CreditPackage = { id: string; credits: number; amountCents: number }

export const CREDIT_PACKAGES: readonly CreditPackage[] = [
  { id: "p30", credits: 30, amountCents: 499 },
  { id: "p70", credits: 70, amountCents: 990 },
  { id: "p200", credits: 200, amountCents: 2490 },
  { id: "p450", credits: 450, amountCents: 4990 },
]
