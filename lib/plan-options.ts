/** Opções do Plano Ilimitado. Preço e duração vêm da configuração (lib/app-config.ts). Serve no navegador e no servidor. */
import type { PlanOption } from "@/lib/app-config"

export const PLAN_OPTIONS: readonly PlanOption[] = ["mensal", "trimestral", "anual"]

export const PLAN_LABEL: Record<PlanOption, string> = { mensal: "Mensal", trimestral: "Trimestral", anual: "Anual" }

export const PLAN_NAME = "Plano Ilimitado"

/** Preço por mês, em centavos, para comparar as opções. */
export function monthlyCents(plan: { valor: number; dias: number }) {
  return Math.round((plan.valor * 30) / Math.max(30, plan.dias - (plan.dias >= 365 ? 5 : 0)))
}

/** Texto do Pix no app do banco. Sem emoji nem acento: os provedores recusam alguns caracteres, e o Asaas recusa mais de 37. */
export function planPixDescription(option: PlanOption) {
  return `Figurinhas - Ilimitado ${PLAN_LABEL[option]}`
}

/** Onde a pessoa estava quando viu a oferta. */
export const OFFER_POINTS = ["limite_envio", "limite_link", "pacote", "anuncio", "perfil"] as const
export type OfferPoint = (typeof OFFER_POINTS)[number]

export function findOfferPoint(value: unknown): OfferPoint {
  return OFFER_POINTS.find((point) => point === value) ?? "perfil"
}

/** Link da tela do plano. */
export function planHref(point: OfferPoint) {
  return `/plano?ponto=${point}`
}

export const PIX_EXPIRES_SECONDS = 30 * 60
