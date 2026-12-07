import { CREDIT_PACKAGES, findCreditPackage, type CreditPackage } from "@/lib/credit-packages"
import type { CreditStatus } from "@/lib/credit-status"

/**
 * O que o editor mostra sobre a cota antes de mandar a figurinha ao bot. Uma situação por vez, na ordem em que custa
 * menos para a pessoa: ativar a conta no WhatsApp (grátis a mais) vem antes de comprar.
 *
 * - unknown: sessão ou saldo ainda carregando, ou a leitura falhou. Nada aparece.
 * - guest: sem conta. O site não sabe a cota (o bot conta pelo número); fica o convite para entrar que já existe.
 * - confirm: conta sem o WhatsApp confirmado. O bot a trata como sem conta e não usa os créditos dela.
 * - free: ainda há grátis hoje (saem com selo).
 * - credit: grátis acabaram, há saldo. A próxima usa 1 crédito e sai sem selo.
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
  if (free.left > 0) return { kind: "free", left: free.left, perDay: free.perDay }
  if (balance > 0) return { kind: "credit", balance }
  return { kind: "empty", perDay: free.perDay, pack: offerPackage(status) }
}

/** Pacote do botão principal: o da última compra (a recarga), ou o mais escolhido. */
export function offerPackage(status: CreditStatus | null): CreditPackage {
  return (
    findCreditPackage(status?.recharge?.packageId) ??
    CREDIT_PACKAGES.find((pack) => pack.featured) ??
    CREDIT_PACKAGES[0]
  )
}

/** Origem dos links para a compra que saem do editor (creditos_visitado.origem). */
export const CREATE_OFFER_ORIGIN = "criar_sem_cota"

/** Kill switch no PostHog: desligada, o editor volta a não oferecer créditos. */
export const CREATE_OFFER_FLAG = "oferta-creditos-criar"
