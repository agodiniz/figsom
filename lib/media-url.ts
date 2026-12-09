const R2_DEV_HOST = /^pub-[a-f0-9]{32}\.r2\.dev$/i

/**
 * Endereço para mostrar a mídia no site. Capa do bucket R2 vai por /m/<caminho>, que a Vercel guarda em cache e
 * repassa para o r2.dev (ver next.config.ts): o r2.dev tem limite de requisições. Vídeo não: o cache da Vercel
 * guarda a primeira resposta e a devolve a qualquer Range (o "bytes=0-1" do Safari viraria o vídeo de todos).
 * Outros endereços ficam como estão.
 */
export function mediaSrc(url: string) {
  try {
    const parsed = new URL(url)
    if (parsed.protocol === "https:" && R2_DEV_HOST.test(parsed.hostname) && /\.jpe?g$/i.test(parsed.pathname)) {
      return `/m${parsed.pathname}`
    }
  } catch {
    // Endereço inválido: devolve como veio.
  }
  return url
}

/** Larguras das capas pelo otimizador do Next: as mesmas de images.imageSizes em next.config.ts. */
export type ThumbWidth = 256 | 384

/**
 * Capa em tamanho de grade: a do bucket R2 passa pelo otimizador de imagens do Next (/_next/image), que devolve
 * WebP na largura pedida em vez do JPG de 512 px. Quem mostra também precisa ter um plano B no onError (mediaPath):
 * outros endereços ficam como em mediaSrc.
 */
export function thumbSrc(url: string, width: ThumbWidth) {
  try {
    const parsed = new URL(url)
    if (parsed.protocol === "https:" && R2_DEV_HOST.test(parsed.hostname) && /\.jpe?g$/i.test(parsed.pathname)) {
      return `/_next/image?url=${encodeURIComponent(url)}&w=${width}&q=75`
    }
  } catch {
    // Endereço inválido: segue o caminho de sempre.
  }
  return mediaSrc(url)
}

/** Espera antes de trocar para o /api/media quando a mídia falha: não multiplica pedidos num limite (429). */
export const MEDIA_RETRY_MS = 1000

export function mediaPath(url: string, download = false) {
  const params = new URLSearchParams({ url })
  if (download) params.set("download", "1")
  return `/api/media?${params.toString()}`
}

/**
 * Onde a mídia das figurinhas pode estar: uma loja pública do Vercel Blob (as antigas, até migrar) ou a URL
 * pública de um bucket do Cloudflare R2. Mesma regra em public/sw.js, na CSP (next.config.ts) e no bot.
 */
export const MEDIA_HOSTS = [/^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/i, R2_DEV_HOST]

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
