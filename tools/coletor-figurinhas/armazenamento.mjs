/**
 * Mesma regra de lib/storage.ts do site: grava no Cloudflare R2 com R2_ACCOUNT_ID, R2_ACCESS_KEY_ID,
 * R2_SECRET_ACCESS_KEY, R2_BUCKET e R2_PUBLIC_URL. O Vercel Blob não é mais usado para gravar.
 */
import { AwsClient } from "aws4fetch"

/** Igual a lib/storage.ts: um ano. Cache curto derruba a nota do PageSpeed ("use um cache eficiente"). */
const CACHE_CONTROL = "public, max-age=31536000, immutable"

export function r2Config() {
  const accountId = process.env.R2_ACCOUNT_ID?.trim()
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim()
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim()
  const bucket = process.env.R2_BUCKET?.trim()
  const publicUrl = process.env.R2_PUBLIC_URL?.trim().replace(/\/+$/, "")
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicUrl) return null
  return {
    endpoint: `https://${accountId}.r2.cloudflarestorage.com/${bucket}`,
    publicUrl,
    client: new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto" }),
  }
}

export function destino() {
  return r2Config() ? "Cloudflare R2" : null
}

/** Grava em `path` (ex.: stickers/<id>.mp4), substituindo o que houver, e devolve a URL pública. */
export async function enviar(path, body, contentType) {
  const r2 = r2Config()
  if (!r2) throw new Error("Defina as R2_* para enviar.")
  const response = await r2.client.fetch(`${r2.endpoint}/${path}`, {
    method: "PUT",
    body,
    headers: { "Content-Type": contentType, "Cache-Control": CACHE_CONTROL },
  })
  if (!response.ok) throw new Error(`R2 PUT ${path}: ${response.status} ${(await response.text()).slice(0, 200)}`)
  return `${r2.publicUrl}/${path}`
}
