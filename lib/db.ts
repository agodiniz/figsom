import { neon } from "@neondatabase/serverless"

export function databaseUrl() {
  const url = process.env.DATABASE_URL?.trim()
  return url ? url : null
}

export function blobToken() {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim()
  return token ? token : null
}

export function getSql() {
  const url = databaseUrl()
  if (!url) return null
  return neon(url)
}
