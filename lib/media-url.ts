export function mediaPath(url: string, download = false) {
  const params = new URLSearchParams({ url })
  if (download) params.set("download", "1")
  return `/api/media?${params.toString()}`
}

export function isPublicBlobUrl(value: string) {
  try {
    const url = new URL(value)
    if (url.protocol !== "https:" || url.username || url.password) return null
    if (!url.hostname.endsWith(".public.blob.vercel-storage.com")) return null
    return url
  } catch {
    return null
  }
}
