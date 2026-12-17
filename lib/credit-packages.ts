import { formatBRL } from "@/lib/format"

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
]

export function findCreditPackage(id: unknown): CreditPackage | null {
  if (typeof id !== "string") return null
  return CREDIT_PACKAGES.find((pack) => pack.id === id) ?? null
}

/** Com este saldo ou menos, quem já teve créditos vê o aviso para recarregar. */
export const LOW_BALANCE = 5

/** Pacote sugerido na recarga: o último comprado, se ainda existir, ou o mais escolhido. */
export function rechargePackage(lastPackageId: string | null) {
  const last = findCreditPackage(lastPackageId)
  return last ?? CREDIT_PACKAGES.find((pack) => pack.featured) ?? CREDIT_PACKAGES[0]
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

/** "30 créditos por R$ 4,99": o menor pacote, para as ofertas de uma linha. */
export function cheapestOfferLabel() {
  const pack = CREDIT_PACKAGES.reduce((low, item) => (item.amountCents < low.amountCents ? item : low))
  return `${pack.credits} créditos por ${formatBRL(pack.amountCents / 100)}`
}
