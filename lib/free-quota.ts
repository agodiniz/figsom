/**
 * Figurinhas com som grátis por dia em cada WhatsApp (vira à meia-noite de Brasília).
 * Precisa ser o mesmo FREE_PER_DAY do bot. Só para código do servidor: no navegador a variável não existe.
 */
export const FREE_PER_DAY = Math.max(0, Number(process.env.FREE_PER_DAY ?? 3))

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
