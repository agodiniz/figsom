import { AwsClient } from "aws4fetch"

/**
 * Onde ficam vídeo e capa das figurinhas: o Cloudflare R2, pela API S3. Grava com as variáveis R2_* e devolve a
 * URL pública do bucket (R2_PUBLIC_URL, hoje um pub-….r2.dev). Sem elas a publicação fica desligada: o Vercel
 * Blob não é mais usado para gravar.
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
  return Boolean(r2Config())
}

/**
 * Um ano no navegador: cada figurinha tem o próprio endereço (o id) e o arquivo não muda. A exceção é o --forcar do
 * coletor, que regrava no mesmo endereço; quem já tinha a versão antiga em cache continua com ela.
 */
const CACHE_CONTROL = "public, max-age=31536000, immutable"

/** Grava em `path` (ex.: stickers/<id>.mp4), substituindo o que houver, e devolve a URL pública. */
export async function putFile(path: string, body: Buffer, contentType: string): Promise<string> {
  const r2 = r2Config()
  if (!r2) throw new Error("R2 não configurado")
  const bytes = new Uint8Array(body)
  const signed = await r2.client.sign(`${r2.endpoint}/${path}`, {
    method: "PUT",
    body: bytes,
    headers: { "Content-Type": contentType, "Cache-Control": CACHE_CONTROL },
  })
  // Só a assinatura vem do aws4fetch. Um Request pronto passado ao fetch do Next é remontado com o corpo como
  // stream: sai sem Content-Length (chunked) e o R2 recusa com 411. Com os bytes no init, o tamanho vai junto.
  const response = await fetch(signed.url, { method: "PUT", headers: signed.headers, body: bytes })
  if (!response.ok) throw new Error(`R2 PUT ${response.status}`)
  return `${r2.publicUrl}/${path}`
}

/**
 * Baixa pela URL pública. Arquivo do bucket vem pela API S3 do R2, que não tem o limite de requisições do
 * r2.dev: é a reserva do /api/media quando o caminho direto falha. Outros endereços vão por fetch comum.
 */
export async function fetchFile(url: string): Promise<Response> {
  const r2 = r2Config()
  if (r2 && url.startsWith(`${r2.publicUrl}/`)) {
    return r2.client.fetch(`${r2.endpoint}/${url.slice(r2.publicUrl.length + 1)}`)
  }
  return fetch(url, { redirect: "error" })
}

/** Apaga pela URL pública. URL de fora do bucket é ignorada. */
export async function deleteFile(url: string) {
  const r2 = r2Config()
  if (!r2 || !url.startsWith(`${r2.publicUrl}/`)) return
  const path = url.slice(r2.publicUrl.length + 1)
  const response = await r2.client.fetch(`${r2.endpoint}/${path}`, { method: "DELETE" })
  if (!response.ok && response.status !== 404) throw new Error(`R2 DELETE ${response.status}`)
}
