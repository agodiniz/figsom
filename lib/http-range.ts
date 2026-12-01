/** Lê um único intervalo `bytes=início-fim` (ou `-sufixo`). Devolve [início, fim] inclusivos. */
export function parseRange(header: string, size: number): [number, number] | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match || size === 0) return null
  const [, rawStart, rawEnd] = match
  if (!rawStart && !rawEnd) return null
  if (!rawStart) {
    const suffix = Number(rawEnd)
    if (suffix === 0) return null
    return [Math.max(0, size - suffix), size - 1]
  }
  const start = Number(rawStart)
  const end = rawEnd ? Math.min(Number(rawEnd), size - 1) : size - 1
  if (start >= size || end < start) return null
  return [start, end]
}
