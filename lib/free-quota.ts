/**
 * Figurinhas com som grátis por dia em cada WhatsApp (vira à meia-noite de Brasília).
 * Precisa ser o mesmo FREE_PER_DAY do bot. Só para código do servidor: no navegador a variável não existe.
 */
export const FREE_PER_DAY = Math.max(0, Number(process.env.FREE_PER_DAY ?? 3))

/** "3 figurinhas grátis" / "1 figurinha grátis". */
export function freeStickersLabel(count = FREE_PER_DAY) {
  return count === 1 ? "1 figurinha grátis" : `${count} figurinhas grátis`
}
