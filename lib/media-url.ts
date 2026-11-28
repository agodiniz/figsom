export function mediaPath(url: string, download = false) {
  const params = new URLSearchParams({ url })
  if (download) params.set("download", "1")
  return `/api/media?${params.toString()}`
}

export function isPublicBlobUrl(value: string) {
  try {
    const url = new URL(value)
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null
    if (!/^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/i.test(url.hostname)) return null
    return url
  } catch {
    return null
  }
}
