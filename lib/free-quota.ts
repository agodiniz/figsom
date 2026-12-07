/**
 * Figurinhas com som grátis por dia em cada WhatsApp (vira à meia-noite de Brasília).
 * Precisa ser o mesmo FREE_PER_DAY do bot. Só para código do servidor: no navegador a variável não existe.
 */
export const FREE_PER_DAY = Math.max(0, Number(process.env.FREE_PER_DAY ?? 3))

/**
 * Quantas das FREE_PER_DAY quem não tem conta com o WhatsApp confirmado pode usar. O resto só sai com a conta.
 * Igual a FREE_GUEST_PER_DAY do bot; nunca passa da base.
 */
export const GUEST_FREE_PER_DAY = Math.min(FREE_PER_DAY, Math.max(0, Number(process.env.FREE_GUEST_PER_DAY ?? 1)))

/** Grátis a mais por dia para a conta com o WhatsApp confirmado. Igual a ACCOUNT_EXTRA_PER_DAY do bot. */
export const ACCOUNT_EXTRA_PER_DAY = Math.max(0, Number(process.env.ACCOUNT_EXTRA_PER_DAY ?? 2))

/** Grátis a mais no dia em que um convite vira (INVITE_EXTRA), até INVITE_EXTRA_MAX_PER_DAY. Iguais aos do bot. */
export const INVITE_EXTRA = Math.max(0, Number(process.env.INVITE_EXTRA ?? 2))
export const INVITE_EXTRA_MAX_PER_DAY = Math.max(0, Number(process.env.INVITE_EXTRA_MAX_PER_DAY ?? 6))

/** Extra de convite hoje, pelo número de convites que viraram hoje. Mesma conta de bot/src/credits.ts. */
export function inviteExtraToday(convertedToday: number) {
  return Math.min(INVITE_EXTRA_MAX_PER_DAY, Math.max(0, convertedToday) * INVITE_EXTRA)
}

/** "3 figurinhas grátis" / "1 figurinha grátis". */
export function freeStickersLabel(count = FREE_PER_DAY) {
  return count === 1 ? "1 figurinha grátis" : `${count} figurinhas grátis`
}

/** Grátis por dia de uma conta com o WhatsApp confirmado, sem contar convites. */
export const ACCOUNT_FREE_PER_DAY = FREE_PER_DAY + ACCOUNT_EXTRA_PER_DAY

/** A conta muda a cota: sem ela, há menos grátis do que com ela. */
export const ACCOUNT_UNLOCKS_FREE = ACCOUNT_FREE_PER_DAY > GUEST_FREE_PER_DAY

/**
 * A regra em poucas palavras, para os textos do site: "1 grátis por dia sem conta, 5 com conta". Sem diferença entre
 * as duas, só "3 figurinhas grátis por dia".
 */
export function freeRuleLabel() {
  if (GUEST_FREE_PER_DAY >= FREE_PER_DAY && ACCOUNT_EXTRA_PER_DAY === 0) return `${freeStickersLabel()} por dia`
  return `${GUEST_FREE_PER_DAY === 1 ? "1 grátis" : `${GUEST_FREE_PER_DAY} grátis`} por dia sem conta, ${ACCOUNT_FREE_PER_DAY} com conta`
}
