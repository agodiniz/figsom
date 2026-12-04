import { del, put } from "@vercel/blob"
import { AwsClient } from "aws4fetch"
import { blobAuth, blobConfigured } from "@/lib/db"

/**
 * Onde ficam vídeo e capa das figurinhas. Com as variáveis R2_* o site grava no Cloudflare R2 e devolve a URL
 * pública do bucket (R2_PUBLIC_URL, hoje um pub-….r2.dev); sem elas, continua no Vercel Blob.
 */
type R2Config = {
  endpoint: string
  publicUrl: string
  client: AwsClient
}

let cached: { key: string; config: R2Config } | null = null

function r2Config(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim()
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim()
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim()
  const bucket = process.env.R2_BUCKET?.trim()
  const publicUrl = process.env.R2_PUBLIC_URL?.trim().replace(/\/+$/, "")
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicUrl) return null
  const key = [accountId, accessKeyId, secretAccessKey, bucket, publicUrl].join("|")
  if (cached?.key === key) return cached.config
  const config = {
    endpoint: `https://${accountId}.r2.cloudflarestorage.com/${bucket}`,
    publicUrl,
    client: new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto" }),
  }
  cached = { key, config }
  return config
}

export function storageConfigured() {
  return Boolean(r2Config() || blobConfigured())
}

/** Vídeo e capa mudam só com --forcar no coletor: uma semana de cache no navegador basta. */
const CACHE_CONTROL = "public, max-age=604800"

/** Grava em `path` (ex.: stickers/<id>.mp4), substituindo o que houver, e devolve a URL pública. */
export async function putFile(path: string, body: Buffer, contentType: string): Promise<string> {
  const r2 = r2Config()
  if (!r2) {
    const blob = await put(path, body, {
      access: "public",
      contentType,
      ...blobAuth(),
      addRandomSuffix: false,
      allowOverwrite: true,
    })
    return blob.url
  }
  const response = await r2.client.fetch(`${r2.endpoint}/${path}`, {
    method: "PUT",
    body: new Uint8Array(body),
    headers: { "Content-Type": contentType, "Cache-Control": CACHE_CONTROL },
  })
  if (!response.ok) throw new Error(`R2 PUT ${response.status}`)
  return `${r2.publicUrl}/${path}`
}

/** Apaga pela URL pública. Uma URL que não é do bucket atual cai no Blob. */
export async function deleteFile(url: string) {
  const r2 = r2Config()
  if (r2 && url.startsWith(`${r2.publicUrl}/`)) {
    const path = url.slice(r2.publicUrl.length + 1)
    const response = await r2.client.fetch(`${r2.endpoint}/${path}`, { method: "DELETE" })
    if (!response.ok && response.status !== 404) throw new Error(`R2 DELETE ${response.status}`)
    return
  }
  if (blobConfigured()) await del(url, blobAuth())
}
