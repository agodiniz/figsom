import { createHash } from "node:crypto"

type Bucket = number[]

const buckets = new Map<string, Bucket>()

export function resetRateLimits() {
  buckets.clear()
}

export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now()
  const recent = (buckets.get(key) ?? []).filter((stamp) => now - stamp < windowMs)
  if (recent.length >= limit) {
    buckets.set(key, recent)
    const retryAfter = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000))
    return { ok: false, retryAfter }
  }
  recent.push(now)
  buckets.set(key, recent)
  if (buckets.size > 5000) {
    const oldest = buckets.keys().next().value
    if (oldest) buckets.delete(oldest)
  }
  return { ok: true, retryAfter: 0 }
}

export function clientAddress(headers: { get(name: string): string | null }) {
  const real = headers.get("x-real-ip")?.trim()
  if (real) return real
  const forwarded = headers.get("x-forwarded-for")
  if (forwarded) {
    const hops = forwarded
      .split(",")
      .map((hop) => hop.trim())
      .filter(Boolean)
    const last = hops.at(-1)
    if (last) return last
  }
  return "local"
}

export function clientKey(request: Request, bucket: string) {
  const hash = createHash("sha256").update(clientAddress(request.headers)).digest("hex").slice(0, 24)
  return `${bucket}:${hash}`
}
