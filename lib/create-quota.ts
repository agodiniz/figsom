import { CREDIT_PACKAGES, findCreditPackage, type CreditPackage } from "@/lib/credit-packages"
import type { CreditStatus } from "@/lib/credit-status"

/**
 * O que o editor mostra sobre a cota antes de mandar a figurinha ao bot. Uma situação por vez, na ordem em que custa
 * menos para a pessoa: ativar a conta no WhatsApp (grátis a mais) vem antes de comprar.
 *
 * - unknown: sessão ou saldo ainda carregando, ou a leitura falhou. Nada aparece.
 * - guest: sem conta. O site não sabe a cota (o bot conta pelo número); fica o convite para entrar que já existe.
 * - confirm: conta sem o WhatsApp confirmado. O bot a trata como sem conta e não usa os créditos dela.
 * - credit: há saldo. A próxima usa 1 crédito e sai sem marca d'água.
 * - free: sem saldo, ainda há grátis hoje (saem com marca d'água).
 * - empty: sem grátis e sem saldo. O bot responderia "Amanhã tem mais": aqui entra a oferta de créditos.
 */
export type CreateQuota =
  | { kind: "unknown" }
  | { kind: "guest" }
  | { kind: "confirm"; unlock: number; balance: number }
  | { kind: "free"; left: number; perDay: number }
  | { kind: "credit"; balance: number }
  | { kind: "empty"; perDay: number; pack: CreditPackage }

export function createQuota(
  session: { pending: boolean; userId: string | null },
  status: CreditStatus | null,
): CreateQuota {
  if (!session.userId) return session.pending ? { kind: "unknown" } : { kind: "guest" }
  if (!status || status.userId !== session.userId || !status.free) return { kind: "unknown" }
  const { balance, free } = status
  if (!free.verified) return { kind: "confirm", unlock: free.unlock, balance }
  // Mesma ordem do bot (bot/src/credits.ts): com saldo, gasta crédito e sai sem marca; sem saldo, a grátis do dia.
  if (balance > 0) return { kind: "credit", balance }
  if (free.left > 0) return { kind: "free", left: free.left, perDay: free.perDay }
  return { kind: "empty", perDay: free.perDay, pack: offerPackage(status) }
}

/** Pacote em destaque: o da última compra (a recarga), ou o menor, para a primeira compra pesar menos. */
export function offerPackage(status: CreditStatus | null): CreditPackage {
  return findCreditPackage(status?.recharge?.packageId) ?? cheapestPackage()
}

export function cheapestPackage(): CreditPackage {
  return CREDIT_PACKAGES.reduce((low, pack) => (pack.amountCents < low.amountCents ? pack : low))
}

/**
 * Por que oferecer créditos antes de abrir o bot, ou null para seguir direto:
 * - sem_cota_conta: conta com o WhatsApp confirmado, sem grátis e sem saldo (o servidor sabe).
 * - segundo_pedido: sem conta, ou com conta sem o WhatsApp confirmado (o bot trata como sem conta), e este aparelho
 *   já pediu hoje as `guestPerDay` grátis de quem não tem conta.
 * Quem ainda tem grátis ou saldo na conta segue direto, e também quem ainda não dá para saber (sessão ou saldo
 * carregando): oferecer a quem tem grátis seria pior que perder uma oferta.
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

/** Origem dos links para a compra que saem da oferta (creditos_visitado.origem). */
export const CREATE_OFFER_ORIGIN = "criar_sem_cota"

/** Origem do link da linha de preço que fica embaixo do botão do WhatsApp. */
export const PRICE_LINE_ORIGIN = "oferta_preco"

/** Origem da compra que sai do modal da marca d'água, no primeiro envio de quem tem conta e não tem crédito. */
export const WATERMARK_MODAL_ORIGIN = "modal_marca"

/** Kill switch no PostHog: desligada, nenhum botão do bot oferece créditos. */
export const CREATE_OFFER_FLAG = "oferta-creditos-criar"

const WATERMARK_MODAL_KEY = "figsom-modal-marca"

/**
 * O modal da marca d'água aparece uma vez por conta neste aparelho: no primeiro envio de quem tem conta e não tem
 * crédito. Depois a oferta segue só no bot, junto com a figurinha que chega com marca.
 */
export function watermarkModalSeen(userId: string): boolean {
  try {
    return localStorage.getItem(`${WATERMARK_MODAL_KEY}:${userId}`) !== null
  } catch {
    // Sem armazenamento, não insiste: o bot ainda oferece depois do envio.
    return true
  }
}

export function markWatermarkModalSeen(userId: string) {
  try {
    localStorage.setItem(`${WATERMARK_MODAL_KEY}:${userId}`, new Date().toISOString())
  } catch {
    // Sem armazenamento: nada a guardar.
  }
}
