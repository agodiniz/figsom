export function formatSeconds(value: number) {
  const seconds = value.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
  return `${seconds}s`
}

export function formatBRL(value: number) {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
}

/** Duração no formato de player, como "0:06". */
export function formatClock(value: number) {
  const total = Math.max(0, Math.round(value))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`
}

/** "1,2 mil", "15", "3 mi". */
export function formatCount(value: number) {
  return new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(value)
}
