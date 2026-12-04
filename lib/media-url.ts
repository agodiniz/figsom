export function mediaPath(url: string, download = false) {
  const params = new URLSearchParams({ url })
  if (download) params.set("download", "1")
  return `/api/media?${params.toString()}`
}

/**
 * Onde a mídia das figurinhas pode estar: uma loja pública do Vercel Blob (as antigas, até migrar) ou a URL
 * pública de um bucket do Cloudflare R2. Mesma regra em public/sw.js, na CSP (next.config.ts) e no bot.
 */
export const MEDIA_HOSTS = [/^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/i, /^pub-[a-f0-9]{32}\.r2\.dev$/i]

export function isPublicMediaUrl(value: string) {
  try {
    const url = new URL(value)
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null
    if (!MEDIA_HOSTS.some((host) => host.test(url.hostname))) return null
    return url
  } catch {
    return null
  }
}
