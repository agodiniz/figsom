/**
 * Funções de analytics sem o PostHog: o servidor (cadastro) e os testes importam daqui.
 * O navegador reexporta em lib/analytics.ts.
 */

/** Faixa de idade do cadastro, para ver o corte de 18 sem guardar a idade exata. */
export function ageRange(age: number): string {
  if (age < 18) return "menor"
  if (age === 18) return "18"
  if (age <= 24) return "19-24"
  if (age <= 34) return "25-34"
  return "35+"
}

/** "tiktok", "instagram", "youtube", "link" ou "arquivo", a partir do link de origem do vídeo. */
export function videoOrigin(link: string | null | undefined): string {
  if (!link) return "arquivo"
  try {
    const host = new URL(link).hostname.replace(/^www\./, "")
    if (/(^|\.)tiktok\.com$/.test(host)) return "tiktok"
    if (/(^|\.)instagram\.com$/.test(host)) return "instagram"
    if (/(^|\.)(youtube\.com|youtu\.be)$/.test(host)) return "youtube"
    return "link"
  } catch {
    return "link"
  }
}

/**
 * Caminho que pode ir numa propriedade de evento. O token de /whatsapp/<token> confirma o WhatsApp de uma
 * pessoa: sai daqui. O resto (pacote, origem, UTM) fica, cortado para não estourar o evento.
 */
export function analyticsPath(path: string): string {
  const redacted = path
    .replace(/\/whatsapp\/[^/?#&\s]+/g, "/whatsapp")
    .replace(/%2Fwhatsapp%2F[^%&#\s]+/gi, "%2Fwhatsapp")
  const hash = redacted.indexOf("#")
  const withoutHash = hash === -1 ? redacted : redacted.slice(0, hash)
  const queryAt = withoutHash.indexOf("?")
  const pathname = queryAt === -1 ? withoutHash : withoutHash.slice(0, queryAt)
  if (queryAt === -1) return pathname.slice(0, 180)
  const params = new URLSearchParams(withoutHash.slice(queryAt + 1))
  params.delete("token")
  const query = params.toString()
  return (query ? `${pathname}?${query}` : pathname).slice(0, 180)
}
