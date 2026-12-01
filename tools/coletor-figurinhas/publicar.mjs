/**
 * Lê saida/manifest.json e publica os MP4 já muxados.
 * Sobe stickers/<id>.mp4, a versão de 5 s e a capa JPEG no Vercel Blob,
 * e grava a linha em stickers com sourceHash e sourceUrl únicos.
 *
 * Uso:
 *   node publicar.mjs --dry-run [--limite N] [--categoria outros]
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
const categoria = categoriaDe(argv)
const manifest = carregarManifest(dir)

const prontos = manifest.itens.filter(
  (item) => item.video && item.thumbnail && item.sourceUrl && item.sourceHash && !item.publicadoEm && !item.erro,
)
const lote = limite == null ? prontos : prontos.slice(0, limite)

console.log(
  dryRun
    ? `Dry-run: ${lote.length} figurinhas, categoria ${categoria}. Nada será enviado.`
    : `Publicando ${lote.length} figurinhas na categoria ${categoria}.`,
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
    const linha = {
      id: item.id,
      title: item.title,
      sourceUrl: item.sourceUrl,
      sourceHash: item.sourceHash,
      duration: item.duration,
      categoria,
      videoBytes: video.length,
      thumbBytes: thumb.length,
      whatsappBytes: whatsapp ? whatsapp.length : null,
      frames: item.frames,
      hasAudio: item.hasAudio,
    }
    if (dryRun) {
      const ja = db ? await jaPublicado(db, item.sourceUrl) : null
      console.log(
        `[dry-run] ${item.id} "${item.title ?? ""}" ${item.duration}s ${item.width}x${item.height} áudio=${item.hasAudio ? "sim" : "não"} quadros=${item.frames} ${ja ? "já está no banco" : "entraria"}`,
      )
      feitos += 1
      continue
    }
    if (await jaPublicado(db, item.sourceUrl)) {
      console.log(`pula ${item.id}: sourceUrl já existe`)
      item.publicadoEm = item.publicadoEm || new Date().toISOString()
      continue
    }
    const id = randomUUID()
    const token = process.env.BLOB_READ_WRITE_TOKEN
    const videoBlob = await put(`stickers/${id}.mp4`, video, {
      access: "public",
      token,
      contentType: "video/mp4",
      addRandomSuffix: false,
    })
    let whatsappUrl = videoBlob.url
    if (whatsapp) {
      const waBlob = await put(`stickers/${id}-wa.mp4`, whatsapp, {
        access: "public",
        token,
        contentType: "video/mp4",
        addRandomSuffix: false,
      })
      whatsappUrl = waBlob.url
    }
    const thumbBlob = await put(`stickers/${id}.jpg`, thumb, {
      access: "public",
      token,
      contentType: "image/jpeg",
      addRandomSuffix: false,
    })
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
    item.publicadoEm = new Date().toISOString()
    item.galleryId = id
    item.videoUrl = videoBlob.url
    gravarManifest(dir, manifest)
    feitos += 1
    console.log(`publicada ${item.id} como ${id}`)
    console.log(JSON.stringify({ ...linha, galleryId: id, videoUrl: videoBlob.url }))
  }
  console.log(dryRun ? `Dry-run de ${feitos} figurinhas.` : `Publicadas ${feitos}.`)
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

async function jaPublicado(db, sourceUrl) {
  if (!db) return false
  const found = await db.query(`SELECT id FROM stickers WHERE "sourceUrl" = $1 LIMIT 1`, [sourceUrl])
  return found.rowCount > 0
}
