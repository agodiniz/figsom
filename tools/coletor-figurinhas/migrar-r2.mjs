/**
 * Copia para o Cloudflare R2 os arquivos das figurinhas que ainda apontam para o Vercel Blob e troca as URLs
 * na tabela stickers. Mantém o caminho (stickers/<id>.mp4, -wa.mp4 e .jpg): só o host muda.
 *
 * Cada arquivo vem da cópia local em saida/ quando a figurinha é do coletor (galleryId no manifest); senão é
 * baixado do Blob. Enquanto a loja do Blob estiver suspensa, essas ficam para depois e o script diz quantas.
 * Pode rodar de novo quantas vezes quiser: só pega o que ainda está no Blob.
 *
 * Uso:
 *   node migrar-r2.mjs --dry-run [--limite N]
 *   node migrar-r2.mjs [--limite N]
 */
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import pg from "pg"
import { enviar, r2Config } from "./armazenamento.mjs"
import { carregarEnv, carregarManifest, gravarManifest, limiteDe, redact, saidaDir, temFlag } from "./lib.mjs"

carregarEnv()

const argv = process.argv
const dir = saidaDir(argv)
const limite = limiteDe(argv)
const dryRun = temFlag(argv, "--dry-run")
const r2 = r2Config()

if (!process.env.DATABASE_URL || !r2) {
  console.error("Defina DATABASE_URL e as R2_* (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL).")
  process.exit(1)
}

/** Arquivo que só existe no Blob, com a loja suspensa: fica para a próxima rodada. */
class Esperar extends Error {}

const BLOB_HOST = /^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/i
const naBlob = (url) => {
  try {
    return BLOB_HOST.test(new URL(url).hostname)
  } catch {
    return false
  }
}

const manifest = existsSync(join(dir, "manifest.json")) ? carregarManifest(dir) : { itens: [] }
const porId = new Map(manifest.itens.filter((item) => item.galleryId).map((item) => [item.galleryId, item]))

const db = new pg.Client({ connectionString: process.env.DATABASE_URL })
await db.connect()

let migradas = 0
let esperando = 0
let falhas = 0
try {
  const { rows } = await db.query(
    `SELECT id, "videoUrl", "whatsappUrl", "thumbnailUrl" FROM stickers
     WHERE "videoUrl" LIKE '%.public.blob.vercel-storage.com/%'
        OR "whatsappUrl" LIKE '%.public.blob.vercel-storage.com/%'
        OR "thumbnailUrl" LIKE '%.public.blob.vercel-storage.com/%'
     ORDER BY "createdAt"`,
  )
  const lote = limite == null ? rows : rows.slice(0, limite)
  console.log(`${rows.length} figurinhas ainda no Blob. ${dryRun ? "Dry-run de" : "Migrando"} ${lote.length} para ${r2.publicUrl}.`)

  for (const row of lote) {
    const item = porId.get(row.id)
    const local = {
      [row.videoUrl]: item?.video,
      [row.thumbnailUrl]: item?.thumbnail,
    }
    if (row.whatsappUrl && row.whatsappUrl !== row.videoUrl) local[row.whatsappUrl] = item?.whatsapp

    const arquivos = [...new Set([row.videoUrl, row.whatsappUrl, row.thumbnailUrl])].filter((url) => url && naBlob(url))
    const origem = (url) => (local[url] && existsSync(join(dir, local[url])) ? "local" : "blob")

    if (dryRun) {
      console.log(`[dry-run] ${row.id}: ${arquivos.map((url) => `${caminho(url)} (${origem(url)})`).join(", ")}`)
      if (arquivos.some((url) => origem(url) === "blob")) esperando += 1
      else migradas += 1
      continue
    }

    try {
      const novas = {}
      for (const url of arquivos) {
        const bytes = origem(url) === "local" ? readFileSync(join(dir, local[url])) : await baixar(url)
        if (!bytes) throw new Esperar()
        novas[url] = await enviar(caminho(url), bytes, url.endsWith(".jpg") ? "image/jpeg" : "video/mp4")
      }
      const troca = (url) => (url && novas[url]) || url
      const { rowCount } = await db.query(
        `UPDATE stickers SET "videoUrl" = $2, "whatsappUrl" = $3, "thumbnailUrl" = $4
         WHERE id = $1 AND "videoUrl" = $5`,
        [row.id, troca(row.videoUrl), troca(row.whatsappUrl), troca(row.thumbnailUrl), row.videoUrl],
      )
      if (rowCount !== 1) throw new Error("a linha mudou durante a cópia")
      if (item) {
        item.videoUrl = troca(row.videoUrl)
        gravarManifest(dir, manifest)
      }
      migradas += 1
      console.log(`migrada ${row.id}`)
    } catch (error) {
      if (error instanceof Esperar) {
        esperando += 1
        console.log(`esperando o Blob: ${row.id}`)
      } else {
        falhas += 1
        console.error(`falhou ${row.id}: ${redact(error instanceof Error ? error.message : error)}`)
      }
    }
  }
} finally {
  await db.end().catch(() => undefined)
}

console.log(
  `${dryRun ? "Seriam migradas" : "Migradas"} ${migradas}.` +
    (esperando ? ` ${esperando} precisam baixar do Blob (com a loja suspensa, ficam para depois).` : "") +
    (falhas ? ` ${falhas} com erro.` : ""),
)
if (falhas) process.exitCode = 1


function caminho(url) {
  return decodeURIComponent(new URL(url).pathname.slice(1))
}

/** Baixa do Blob. Loja suspensa (403) devolve null para tentar de novo depois. */
async function baixar(url) {
  const response = await fetch(url, { redirect: "error" })
  if (response.status === 403) return null
  if (!response.ok) throw new Error(`Blob ${response.status} em ${caminho(url)}`)
  return Buffer.from(await response.arrayBuffer())
}
