/** Pacotes de créditos à venda. 1 crédito = 1 figurinha com som entregue pelo bot. Créditos não expiram. */

export type CreditPackage = {
  id: string
  credits: number
  amountCents: number
  featured?: boolean
}

export const CREDIT_PACKAGES: readonly CreditPackage[] = [
  { id: "p30", credits: 30, amountCents: 499 },
  { id: "p70", credits: 70, amountCents: 990, featured: true },
  { id: "p200", credits: 200, amountCents: 2490 },
  { id: "p450", credits: 450, amountCents: 4990 },
]

export function findCreditPackage(id: unknown): CreditPackage | null {
  if (typeof id !== "string") return null
  return CREDIT_PACKAGES.find((pack) => pack.id === id) ?? null
}

/** Texto do Pix no app do banco. Sem emoji nem acento: os provedores recusam alguns caracteres. */
export function pixDescription(pack: CreditPackage) {
  return `Figurinhas com audio - ${pack.credits} creditos`
}

/** Preço de cada figurinha no pacote, em reais. */
export function pricePerCredit(pack: CreditPackage) {
  return pack.amountCents / pack.credits / 100
}

/** Quanto cada figurinha sai mais barata que no menor pacote, em %. 0 no próprio menor pacote. */
export function discountPercent(pack: CreditPackage) {
  const base = CREDIT_PACKAGES[0]
  const percent = Math.round((1 - pack.amountCents / pack.credits / (base.amountCents / base.credits)) * 100)
  return Math.max(0, percent)
}
