/** Preço de um café, em reais. Os botões oferecem 1, 3 ou 5 cafés, como no Buy Me a Coffee. */
export const COFFEE_PRICE = 5
export const COFFEE_COUNTS = [1, 3, 5] as const
export type CoffeeCount = (typeof COFFEE_COUNTS)[number]
