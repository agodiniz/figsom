/** Quem vê a figurinha: pública entra no feed; privada só chega a quem tem o código dela. */
export const VISIBILITIES = ["publica", "privada"] as const

export type Visibility = (typeof VISIBILITIES)[number]

/** Sem o campo (página antiga aberta) vale pública, como sempre foi. Null quando o valor não existe. */
export function parseVisibility(value: unknown): Visibility | null {
  if (value === null || value === undefined) return "publica"
  return VISIBILITIES.find((option) => option === value) ?? null
}
