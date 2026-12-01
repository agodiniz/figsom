import { neon } from "@neondatabase/serverless"

export function databaseUrl() {
  const url = process.env.DATABASE_URL?.trim()
  return url ? url : null
}

export function blobToken() {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim()
  return token ? token : null
}

/**
 * Na Vercel a loja Blob vem ligada por OIDC (só BLOB_STORE_ID, sem token); local usa o token do
 * .env.local. Com qualquer um dos dois o SDK se autentica sozinho.
 */
export function blobConfigured() {
  return Boolean(blobToken() || process.env.BLOB_STORE_ID?.trim())
}

/** Opções de autenticação para put/del: o token quando existe; senão o SDK usa OIDC. */
export function blobAuth() {
  const token = blobToken()
  return token ? { token } : {}
}

export function getSql() {
  const url = databaseUrl()
  if (!url) return null
  return neon(url)
}
