import { lookup } from "node:dns/promises"
import { isIP } from "node:net"

/**
 * fetch para endereços que vêm de fora (scrapers, yt-dlp): segue os redirecionamentos um a um e confere cada
 * salto antes de pedir. Só https, sem usuário/senha na URL, e nunca para um IP interno (localhost, rede
 * privada, metadados da nuvem). O `redirect: "follow"` do fetch fazia o pedido antes de dar para conferir.
 */
export class UnsafeUrlError extends Error {}

const MAX_REDIRECTS = 5

export function isPrivateAddress(address: string): boolean {
  const ip = address.replace(/^\[|\]$/g, "").toLowerCase()
  const version = isIP(ip)
  if (version === 4) {
    const [a, b] = ip.split(".").map(Number) as [number, number]
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    )
  }
  if (version === 6) {
    if (ip === "::" || ip === "::1") return true
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip)
    if (mapped) return isPrivateAddress(mapped[1]!)
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(ip)
  }
  return false
}

async function assertPublicHttps(url: URL) {
  if (url.protocol !== "https:" || url.username || url.password) throw new UnsafeUrlError("endereço recusado")
  const host = url.hostname.replace(/^\[|\]$/g, "")
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal")) {
    throw new UnsafeUrlError("endereço interno")
  }
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true })
  if (addresses.length === 0 || addresses.some((entry) => isPrivateAddress(entry.address))) {
    throw new UnsafeUrlError("endereço interno")
  }
}

export async function safeFetch(input: string, init: RequestInit = {}): Promise<Response> {
  let url = new URL(input)
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicHttps(url)
    const response = await fetch(url, { ...init, redirect: "manual" })
    const location = response.headers.get("location")
    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel().catch(() => undefined)
      url = new URL(location, url)
      continue
    }
    return response
  }
  throw new UnsafeUrlError("redirecionamentos demais")
}
