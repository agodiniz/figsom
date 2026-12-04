import { useSyncExternalStore } from "react"

/**
 * Convite da conta logada, guardado no navegador (components/invite/invite-links.tsx busca uma vez em /api/convite).
 * Os links de figurinha que a pessoa compartilha levam `?c=<código>`: quem abre e cria conta fica ligado a ela, como
 * pelo link /convite/<código>. Fica síncrono de propósito: o navigator.share precisa sair no mesmo toque, sem esperar
 * rede.
 */

/** Parâmetro do código no link da figurinha. Curto: o link vai em mensagem. */
export const INVITE_PARAM = "c"

export type InviteOffer = {
  code: string
  /** Grátis a mais para quem convida, no dia em que o convite vale (INVITE_EXTRA). */
  perInvite: number
  /** Grátis a mais por dia para a pessoa convidada que confirma o WhatsApp (ACCOUNT_EXTRA_PER_DAY). */
  accountExtra: number
}

let current: InviteOffer | null = null
const listeners = new Set<() => void>()

export function setInviteOffer(offer: InviteOffer | null) {
  if (offer?.code === current?.code && offer?.perInvite === current?.perInvite) return
  current = offer
  for (const listener of listeners) listener()
}

export function inviteOffer() {
  return current
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** O convite da conta logada, ou null (sem conta, ainda carregando ou com o convite desligado). */
export function useInviteOffer() {
  return useSyncExternalStore(subscribe, inviteOffer, () => null)
}

export function isInviteOffer(value: unknown): value is InviteOffer {
  const offer = value as InviteOffer | null
  return (
    typeof offer?.code === "string" &&
    typeof offer.perInvite === "number" &&
    typeof offer.accountExtra === "number"
  )
}

/** O link com o código de quem compartilha, quando há conta; sem conta, o link como veio. */
export function withInviteCode(url: string, code = current?.code) {
  if (!code) return url
  const parsed = new URL(url)
  parsed.searchParams.set(INVITE_PARAM, code)
  return parsed.toString()
}
