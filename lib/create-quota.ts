import type { CreditStatus } from "@/lib/credit-status"

/**
 * O que o editor mostra sobre a cota antes de mandar a figurinha ao bot. Uma situação por vez, na mesma ordem em que o
 * bot cobra (bot/src/credits.ts): plano, crédito, envios grátis.
 *
 * - unknown: sessão ou saldo ainda carregando, ou a leitura falhou. Nada aparece.
 * - guest: sem conta. O site não sabe a cota (o bot conta pelo número); fica o convite para entrar que já existe.
 * - confirm: conta sem o WhatsApp confirmado. O bot a trata como sem conta.
 * - plan: Plano Ilimitado valendo.
 * - credit: há créditos antigos ou de convite. A próxima usa 1.
 * - free: ainda há envios grátis hoje.
 * - empty: sem envios hoje. Aqui entra a oferta do plano.
 */
export type CreateQuota =
  | { kind: "unknown" }
  | { kind: "guest" }
  | { kind: "confirm"; unlock: number }
  | { kind: "plan" }
  | { kind: "credit"; balance: number }
  | { kind: "free"; left: number; perDay: number }
  | { kind: "empty"; perDay: number }

export function createQuota(
  session: { pending: boolean; userId: string | null },
  status: CreditStatus | null,
): CreateQuota {
  if (!session.userId) return session.pending ? { kind: "unknown" } : { kind: "guest" }
  if (!status || status.userId !== session.userId || !status.free) return { kind: "unknown" }
  const { balance, free, plan } = status
  if (!free.verified) return { kind: "confirm", unlock: free.unlock }
  if (plan.active) return { kind: "plan" }
  if (balance > 0) return { kind: "credit", balance }
  if (free.left > 0) return { kind: "free", left: free.left, perDay: free.perDay }
  return { kind: "empty", perDay: free.perDay }
}

/**
 * Por que oferecer o plano antes de abrir o bot, ou null para seguir direto:
 * - sem_cota_conta: conta com o WhatsApp confirmado, sem envios hoje e sem saldo (o servidor sabe).
 * - segundo_pedido: sem conta, ou com conta sem o WhatsApp confirmado (o bot trata como sem conta), e este aparelho
 *   já pediu hoje os envios de quem não tem conta.
 * Quem ainda tem como enviar segue direto, e também quem ainda não dá para saber (sessão ou saldo carregando):
 * oferecer a quem tem envio sobrando seria pior que perder uma oferta.
 */
export type OfferReason = "sem_cota_conta" | "segundo_pedido"

export function offerReason(quota: CreateQuota, requestsToday: number, guestPerDay: number): OfferReason | null {
  if (quota.kind === "empty") return "sem_cota_conta"
  if (quota.kind !== "guest" && quota.kind !== "confirm") return null
  return requestsToday >= guestPerDay ? "segundo_pedido" : null
}

/** Propriedades de conta que vão em todo evento da oferta. */
export function quotaProps(quota: CreateQuota) {
  if (quota.kind === "unknown") return { tem_conta: null, whatsapp_confirmado: null }
  if (quota.kind === "guest") return { tem_conta: false, whatsapp_confirmado: false }
  if (quota.kind === "confirm") return { tem_conta: true, whatsapp_confirmado: false }
  return { tem_conta: true, whatsapp_confirmado: true }
}

/** Kill switch no PostHog: desligada, nenhum botão do bot oferece o plano. */
export const CREATE_OFFER_FLAG = "oferta-creditos-criar"
