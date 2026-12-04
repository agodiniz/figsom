/**
 * Lê saida/manifest.json e publica os MP4 já muxados.
 * Sobe stickers/<id>.mp4, a versão de 5 s e a capa JPEG no Vercel Blob,
 * e grava a linha em stickers com sourceHash e sourceUrl únicos.
 *
 * Pula os itens que já têm publicadoEm no manifest: cada put() gasta operações
 * avançadas do Blob, e reenviar o lote inteiro estourou a cota do plano Hobby.
 * Com --forcar, reenvia também esses. Se o sourceUrl já existir no banco,
 * substitui os arquivos e atualiza o registro.
 *
 * Uso:
 *   node publicar.mjs --dry-run [--limite N] [--categoria outros] [--forcar]
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { put } from "@vercel/blob"
import pg from "pg"
import { randomUUID } from "node:crypto"
import {
  carregarEnv,
  carregarManifest,
  categoriaDe,
  gravarManifest,
  limiteDe,
  redact,
  saidaDir,
  temFlag,
} from "./lib.mjs"

carregarEnv()

const argv = process.argv
const dir = saidaDir(argv)
const limite = limiteDe(argv)
const dryRun = temFlag(argv, "--dry-run")
const forcar = temFlag(argv, "--forcar")
const categoria = categoriaDe(argv)
const manifest = carregarManifest(dir)

const prontos = manifest.itens.filter(
  (item) => item.video && item.thumbnail && item.sourceUrl && item.sourceHash && !item.erro,
)
const pendentes = forcar ? prontos : prontos.filter((item) => !item.publicadoEm)
const pulados = prontos.length - pendentes.length
const lote = limite == null ? pendentes : pendentes.slice(0, limite)

if (pulados > 0) {
  console.log(`Pulando ${pulados} já publicadas. Use --forcar para reenviar.`)
}

console.log(
  dryRun
    ? `Dry-run: ${lote.length} figurinhas, categoria ${categoria}. Nada será enviado.`
    : `Publicando/atualizando ${lote.length} figurinhas na categoria ${categoria}.`,
)

if (!dryRun && (!process.env.DATABASE_URL || !process.env.BLOB_READ_WRITE_TOKEN)) {
  console.error("Defina DATABASE_URL e BLOB_READ_WRITE_TOKEN para publicar. O dry-run não precisa deles.")
  process.exit(1)
}

const db = await abrirDb(dryRun)

try {
  let feitos = 0
  for (const item of lote) {
    const video = readFileSync(join(dir, item.video))
    const thumb = readFileSync(join(dir, item.thumbnail))
    const whatsapp = item.whatsapp ? readFileSync(join(dir, item.whatsapp)) : null

    const existente = db ? await buscarPorSourceUrl(db, item.sourceUrl) : null

    if (dryRun) {
      console.log(
        `[dry-run] ${item.id} "${item.title ?? ""}" ${item.duration}s ${item.width}x${item.height} áudio=${item.hasAudio ? "sim" : "não"} ${existente ? "substituiria" : "entraria"}`,
      )
      feitos += 1
      continue
    }

    const token = process.env.BLOB_READ_WRITE_TOKEN
    const id = existente?.id || randomUUID()

    const videoBlob = await put(`stickers/${id}.mp4`, video, {
      access: "public",
      token,
      contentType: "video/mp4",
      addRandomSuffix: false,
      allowOverwrite: true,
    })

    let whatsappUrl = videoBlob.url
    if (whatsapp) {
      const waBlob = await put(`stickers/${id}-wa.mp4`, whatsapp, {
        access: "public",
        token,
        contentType: "video/mp4",
        addRandomSuffix: false,
        allowOverwrite: true,
      })
      whatsappUrl = waBlob.url
    }

    const thumbBlob = await put(`stickers/${id}.jpg`, thumb, {
      access: "public",
      token,
      contentType: "image/jpeg",
      addRandomSuffix: false,
      allowOverwrite: true,
    })

    if (existente) {
      await db.query(
        `UPDATE stickers SET
           title = $2,
           "thumbnailUrl" = $3,
           "videoUrl" = $4,
           "whatsappUrl" = $5,
           duration = $6,
           category = $7,
           "sourceHash" = $8
         WHERE id = $1`,
        [
          id,
          item.title,
          thumbBlob.url,
          videoBlob.url,
          whatsappUrl,
          item.duration,
          categoria,
          item.sourceHash,
        ],
      )
      console.log(`atualizada ${item.id} (id=${id})`)
    } else {
      await db.query(
        `INSERT INTO stickers (id, title, "thumbnailUrl", "videoUrl", "whatsappUrl", duration, category, "sourceHash", "sourceUrl")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          id,
          item.title,
          thumbBlob.url,
          videoBlob.url,
          whatsappUrl,
          item.duration,
          categoria,
          item.sourceHash,
          item.sourceUrl,
        ],
      )
      console.log(`publicada ${item.id} como ${id}`)
    }

    item.publicadoEm = new Date().toISOString()
    item.galleryId = id
    item.videoUrl = videoBlob.url
    gravarManifest(dir, manifest)
    feitos += 1
  }
  console.log(dryRun ? `Dry-run de ${feitos} figurinhas.` : `Processadas ${feitos}.`)
} catch (error) {
  console.error(redact(error instanceof Error ? error.message : error))
  process.exitCode = 1
} finally {
  if (db) await db.end().catch(() => undefined)
}

async function abrirDb(dryRun) {
  if (!process.env.DATABASE_URL) return null
  try {
    const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
    await client.connect()
    return client
  } catch (error) {
    if (dryRun) {
      console.error(`Banco indisponível no dry-run: ${redact(error instanceof Error ? error.message : error)}`)
      return null
    }
    throw error
  }
}

async function buscarPorSourceUrl(db, sourceUrl) {
  if (!db) return null
  const found = await db.query(`SELECT id FROM stickers WHERE "sourceUrl" = $1 LIMIT 1`, [sourceUrl])
  return found.rows[0] || null
}