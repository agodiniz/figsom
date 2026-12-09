/**
 * Lê saida/manifest.json e publica os MP4 já muxados.
 * Sobe stickers/<id>.mp4, a versão de 5 s e a capa JPEG no Cloudflare R2,
 * e grava a linha em stickers com sourceHash e sourceUrl únicos.
 *
 * SEO: antes de gravar, cada item passa por prepararSeo (lib.mjs). O nome perde o "🔊" e a palavra cortada, e a
 * categoria sai do assunto, para a figurinha cair na página /figurinhas-com-audio/<categoria> certa. Sem nome que
 * preste, a figurinha entra sem título: fica no feed, mas o site a deixa fora do Google.
 *
 * Pula os itens que já têm publicadoEm no manifest: no Blob cada envio gastava
 * operações avançadas, e reenviar o lote inteiro estourou a cota do plano Hobby.
 * Com --forcar, reenvia também esses. Se o sourceUrl já existir no banco,
 * substitui os arquivos e atualiza o registro.
 *
 * Com --metadados, não sobe arquivo nenhum: só acerta nome e categoria das que já estão no banco.
 *
 * Uso:
 *   node publicar.mjs --dry-run [--limite N] [--categoria slug] [--forcar] [--metadados]
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { destino, enviar } from "./armazenamento.mjs"
import pg from "pg"
import { randomUUID } from "node:crypto"
import {
  CATEGORIA_SEM_ASSUNTO,
  carregarEnv,
  carregarManifest,
  categoriaDe,
  gravarManifest,
  limiteDe,
  prepararSeo,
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
const soMetadados = temFlag(argv, "--metadados")
/** Com --categoria, todas vão para ela. Sem, cada uma vai para a do assunto. */
const categoriaForcada = categoriaDe(argv, { padrao: null })
const manifest = carregarManifest(dir)

for (const item of manifest.itens) prepararSeo(item)
if (!dryRun) gravarManifest(dir, manifest)

const prontos = manifest.itens.filter(
  (item) => item.video && item.thumbnail && item.sourceUrl && item.sourceHash && !item.erro && !item.duplicadaDe,
)
const pendentes = soMetadados
  ? prontos.filter((item) => item.publicadoEm)
  : forcar
    ? prontos
    : prontos.filter((item) => !item.publicadoEm)
const pulados = prontos.length - pendentes.length
const lote = limite == null ? pendentes : pendentes.slice(0, limite)

if (pulados > 0 && !soMetadados) {
  console.log(`Pulando ${pulados} já publicadas. Use --forcar para reenviar ou --metadados para só acertar nome e categoria.`)
}

const destinoCategoria = categoriaForcada ? `categoria ${categoriaForcada}` : "categoria pelo assunto"
console.log(
  dryRun
    ? `Dry-run: ${lote.length} figurinhas, ${destinoCategoria}. Nada será enviado nem gravado.`
    : soMetadados
      ? `Acertando nome e categoria de ${lote.length} figurinhas já publicadas, ${destinoCategoria}. Nenhum arquivo sobe.`
      : `Publicando/atualizando ${lote.length} figurinhas, ${destinoCategoria}.`,
)

if (!dryRun && (!process.env.DATABASE_URL || (!soMetadados && !destino()))) {
  console.error(
    soMetadados
      ? "Defina DATABASE_URL para acertar os metadados. O dry-run não precisa dele."
      : "Defina DATABASE_URL e as R2_* para publicar. O dry-run não precisa deles.",
  )
  process.exit(1)
}
if (!dryRun && !soMetadados) console.log(`Arquivos vão para o ${destino()}.`)

/** Categoria a gravar. A que alguém já trocou no banco (diferente de "outros") fica, a não ser com --categoria. */
function categoriaDo(item) {
  return categoriaForcada ?? item.category ?? CATEGORIA_SEM_ASSUNTO
}

const SQL_CATEGORIA = `CASE WHEN $3::boolean OR category IS NULL OR category = 'outros' THEN $2 ELSE category END`

const resumo = { comNome: 0, semNome: 0, porCategoria: {} }
function contar(item) {
  if (item.title) resumo.comNome += 1
  else resumo.semNome += 1
  const categoria = categoriaDo(item)
  resumo.porCategoria[categoria] = (resumo.porCategoria[categoria] ?? 0) + 1
}

const db = await abrirDb(dryRun)

try {
  let feitos = 0
  let duplicadas = 0
  let falhas = 0
  for (const item of lote) {
    try {
      const categoria = categoriaDo(item)

      if (soMetadados) {
        if (dryRun) {
          console.log(`[dry-run] ${item.id} ${categoria} "${item.title ?? "(sem nome, fora do Google)"}"`)
        } else {
          const result = await db.query(
            `UPDATE stickers SET title = $4, category = ${SQL_CATEGORIA} WHERE "sourceUrl" = $1 RETURNING id, category`,
            [item.sourceUrl, categoria, Boolean(categoriaForcada), item.title],
          )
          if (result.rowCount === 0) console.log(`não está no banco: ${item.id}`)
          else console.log(`acertada ${item.id} ${result.rows[0].category} "${item.title ?? ""}"`)
        }
        contar(item)
        feitos += 1
        continue
      }

      const video = readFileSync(join(dir, item.video))
      const thumb = readFileSync(join(dir, item.thumbnail))
      const whatsapp = item.whatsapp ? readFileSync(join(dir, item.whatsapp)) : null

      const existente = db ? await buscarPorSourceUrl(db, item.sourceUrl) : null

      // O LoveCell às vezes tem o mesmo arquivo em duas páginas. O banco aceita
      // um sourceHash só: pula antes de subir qualquer arquivo para o R2.
      const mesmoArquivo = db ? await buscarPorSourceHash(db, item.sourceHash) : null
      if (mesmoArquivo && mesmoArquivo.id !== existente?.id) {
        console.log(`duplicada ${item.id}: mesmo arquivo de ${mesmoArquivo.sourceUrl ?? mesmoArquivo.id}, pulando`)
        if (!dryRun) {
          item.duplicadaDe = mesmoArquivo.sourceUrl ?? mesmoArquivo.id
          gravarManifest(dir, manifest)
        }
        duplicadas += 1
        continue
      }

      if (dryRun) {
        console.log(
          `[dry-run] ${item.id} ${categoria} "${item.title ?? "(sem nome, fora do Google)"}" ${item.duration}s ${item.width}x${item.height} áudio=${item.hasAudio ? "sim" : "não"} ${existente ? "substituiria" : "entraria"}`,
        )
        contar(item)
        feitos += 1
        continue
      }

      const id = existente?.id || randomUUID()

      const videoUrl = await enviar(`stickers/${id}.mp4`, video, "video/mp4")
      const whatsappUrl = whatsapp ? await enviar(`stickers/${id}-wa.mp4`, whatsapp, "video/mp4") : videoUrl
      const thumbnailUrl = await enviar(`stickers/${id}.jpg`, thumb, "image/jpeg")

      if (existente) {
        await db.query(
          `UPDATE stickers SET
             category = ${SQL_CATEGORIA},
             title = $4,
             "thumbnailUrl" = $5,
             "videoUrl" = $6,
             "whatsappUrl" = $7,
             duration = $8,
             "sourceHash" = $9
           WHERE id = $1`,
          [
            id,
            categoria,
            Boolean(categoriaForcada),
            item.title,
            thumbnailUrl,
            videoUrl,
            whatsappUrl,
            item.duration,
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
            thumbnailUrl,
            videoUrl,
            whatsappUrl,
            item.duration,
            categoria,
            item.sourceHash,
            item.sourceUrl,
          ],
        )
        console.log(`publicada ${item.id} como ${id}`)
      }

      contar(item)
      item.publicadoEm = new Date().toISOString()
      item.galleryId = id
      item.videoUrl = videoUrl
      gravarManifest(dir, manifest)
      feitos += 1
    } catch (error) {
      falhas += 1
      process.exitCode = 1
      console.error(`falha ${item.id}: ${redact(error instanceof Error ? error.message : error)}`)
    }
  }
  console.log(
    `${dryRun ? `Dry-run de ${feitos} figurinhas.` : `Processadas ${feitos}.`}` +
      (duplicadas ? ` Duplicadas puladas: ${duplicadas}.` : "") +
      (falhas ? ` Falhas: ${falhas}.` : ""),
  )
  if (feitos > 0) {
    const categorias = Object.entries(resumo.porCategoria)
      .sort((a, b) => b[1] - a[1])
      .map(([slug, n]) => `${slug} ${n}`)
      .join(", ")
    console.log(`SEO: ${resumo.comNome} com nome (entram no sitemap e no Google), ${resumo.semNome} sem nome (só no feed).`)
    console.log(`Categorias: ${categorias}.`)
    if (!dryRun) {
      console.log("O sitemap lê o banco a cada acesso. As páginas /figurinhas-com-audio/<categoria> se renovam em até 1 hora.")
    }
  }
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

async function buscarPorSourceHash(db, sourceHash) {
  if (!db) return null
  const found = await db.query(`SELECT id, "sourceUrl" FROM stickers WHERE "sourceHash" = $1 LIMIT 1`, [sourceHash])
  return found.rows[0] || null
}

async function buscarPorSourceUrl(db, sourceUrl) {
  if (!db) return null
  const found = await db.query(`SELECT id FROM stickers WHERE "sourceUrl" = $1 LIMIT 1`, [sourceUrl])
  return found.rows[0] || null
}