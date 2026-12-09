/**
 * Junta o WebP animado e o áudio num MP4 512×512 H.264/AAC de até 8 s,
 * mais a versão de 5 s quando o trecho é mais longo, e uma capa JPEG.
 *
 * O ffmpeg não decodifica esse WebP animado ("image data not found").
 * Os quadros saem do anim_dump/webpmux e só então entram no ffmpeg.
 *
 * Uso: node muxar.mjs [--limite N]
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import libwebp from "libwebp-static"
import {
  MAX_SECONDS,
  WHATSAPP_SECONDS,
  alvoSegundos,
  carregarManifest,
  executar,
  gravarManifest,
  limiteDe,
  montarConcat,
  parseWebpmuxInfo,
  prepararSeo,
  saidaDir,
} from "./lib.mjs"

const ANIM_DUMP = libwebp.anim_dump

const FILTRO = [
  "crop=512:420:0:0",
  "scale=512:512:force_original_aspect_ratio=decrease:flags=lanczos:force_divisible_by=2",
  "pad=512:512:(ow-iw)/2:(oh-ih)/2:color=black",
  "setsar=1",
  "format=yuv420p",
].join(",")

const argv = process.argv
const dir = saidaDir(argv)
const limite = limiteDe(argv)

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await muxarTudo()
}

async function muxarTudo() {
  const manifest = carregarManifest(dir)
  // Itens coletados antes das regras de SEO ganham nome limpo e categoria aqui, sem precisar coletar de novo.
  for (const item of manifest.itens) prepararSeo(item)
  gravarManifest(dir, manifest)
  const pendentes = manifest.itens.filter((item) => item.webp && item.audio && !item.video)
  const lote = limite == null ? pendentes : pendentes.slice(0, limite)
  console.log(`Mux: ${lote.length} figurinhas.`)
  let ok = 0
  for (const item of lote) {
    try {
      const resultado = await muxarItem(dir, item)
      Object.assign(item, resultado, { erro: null })
      gravarManifest(dir, manifest)
      ok += 1
      console.log(
        `${item.id} ${resultado.duration.toFixed(2)}s ${resultado.width}x${resultado.height} áudio=${resultado.hasAudio} quadros=${resultado.frames} whatsapp=${resultado.whatsapp ? "sim" : "não"}`,
      )
    } catch (error) {
      item.erro = error instanceof Error ? error.message.slice(0, 300) : String(error)
      gravarManifest(dir, manifest)
      console.error(`falha ${item.id}: ${item.erro}`)
    }
  }
  console.log(`Mux encerrado. ok=${ok}`)
  if (ok === 0 && lote.length > 0) process.exitCode = 1
}

export async function muxarItem(dir, item) {
  const pasta = join(dir, "itens", item.id)
  const webpPath = join(dir, item.webp)
  const audioPath = join(dir, item.audio)
  const info = parseWebpmuxInfo((await executar("webpmux", ["-info", webpPath])).stdout)
  if (!info.frames.length) throw new Error("webpmux não listou quadros.")

  const trabalho = mkdtempSync(join(tmpdir(), `figsom-${item.id}-`))
  try {
    await executar(ANIM_DUMP, ["-folder", trabalho, webpPath])
    const quadros = info.frames.map((frame, index) => ({
      path: join(trabalho, `dump_${String(index).padStart(4, "0")}.png`),
      durationMs: frame.durationMs > 0 ? frame.durationMs : 100,
    }))
    const audio = await probe(audioPath)
    if (!audio.hasAudio) throw new Error("O arquivo de áudio não tem faixa de som.")
    const duration = alvoSegundos(audio.duration)
    const lista = join(trabalho, "quadros.txt")
    writeFileSync(lista, montarConcat(quadros, duration))
    const video = join(pasta, "figurinha.mp4")
    await codificar(lista, audioPath, video, duration)
    let whatsapp = null
    if (duration > WHATSAPP_SECONDS) {
      whatsapp = join(pasta, "whatsapp.mp4")
      await codificar(lista, audioPath, whatsapp, WHATSAPP_SECONDS)
    }
    const thumb = join(pasta, "capa.jpg")
    await executar("ffmpeg", [
      "-y",
      "-loglevel",
      "error",
      "-i",
      quadros[0].path,
      "-vf",
      FILTRO,
      "-frames:v",
      "1",
      "-q:v",
      "4",
      thumb,
    ])
    const videoInfo = await probe(video)
    const animado = info.frames.length > 1
    if (!videoInfo.hasAudio) throw new Error("O MP4 saiu sem áudio.")
    if (videoInfo.frames < 2 && animado) {
      throw new Error("O MP4 saiu sem movimento.")
    }
    const videoBytes = readFileSync(video).length
    if (videoBytes > 3_500_000) {
      throw new Error(`O MP4 passou de 3,5 MB (${videoBytes}).`)
    }
    if (videoInfo.width !== 512 || videoInfo.height !== 512) {
      throw new Error(`O MP4 saiu ${videoInfo.width}x${videoInfo.height}.`)
    }
    if (videoInfo.duration > MAX_SECONDS + 0.35) {
      throw new Error(`O MP4 passou de 8 s (${videoInfo.duration}).`)
    }
    let whatsappDuration = null
    if (whatsapp) {
      const wa = await probe(whatsapp)
      whatsappDuration = wa.duration
      if (!wa.hasAudio || wa.duration > WHATSAPP_SECONDS + 0.35) {
        throw new Error("A versão de 5 s ficou inválida.")
      }
    }
    const thumbBytes = readFileSync(thumb).length
    if (thumbBytes > 400_000) throw new Error("A capa passou de 400 KB.")
    return {
      video: `itens/${item.id}/figurinha.mp4`,
      whatsapp: whatsapp ? `itens/${item.id}/whatsapp.mp4` : null,
      thumbnail: `itens/${item.id}/capa.jpg`,
      duration: Math.round(videoInfo.duration * 100) / 100,
      whatsappDuration: whatsappDuration == null ? null : Math.round(whatsappDuration * 100) / 100,
      width: videoInfo.width,
      height: videoInfo.height,
      frames: videoInfo.frames,
      sourceFrames: info.frames.length,
      hasAudio: true,
      hasMotion: animado && videoInfo.frames > 1,
      videoBytes,
    }
  } finally {
    rmSync(trabalho, { recursive: true, force: true })
  }
}

async function codificar(lista, audio, destino, segundos) {
  await executar("ffmpeg", [
    "-y",
    "-loglevel",
    "error",
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    lista,
    "-i",
    audio,
    "-t",
    segundos.toFixed(3),
    "-map",
    "0:v:0",
    "-map",
    "1:a:0",
    "-vf",
    // Taxa fixa e o último quadro repetido até o fim: sem isso, uma animação
    // que termina num quadro longo (ex.: 2,9 s) acaba no início desse quadro
    // e o MP4 sai mais curto que o áudio.
    `${FILTRO},fps=25,tpad=stop_mode=clone:stop=-1`,
    "-af",
    `apad=whole_dur=${segundos.toFixed(3)}`,
    "-threads",
    "1",
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-crf",
    "28",
    "-maxrate",
    "700k",
    "-bufsize",
    "1400k",
    "-pix_fmt",
    "yuv420p",
    "-profile:v",
    "baseline",
    "-level",
    "3.1",
    "-bf",
    "0",
    "-c:a",
    "aac",
    "-b:a",
    "96k",
    "-ac",
    "2",
    "-ar",
    "44100",
    "-movflags",
    "+faststart",
    "-shortest",
    destino,
  ])
  const info = await probe(destino)
  if (!Number.isFinite(info.duration) || info.duration + 0.2 < segundos) {
    throw new Error(`O MP4 ficou curto demais (${info.duration}s, esperado ${segundos}s).`)
  }
}

async function probe(path) {
  const { stdout } = await executar("ffprobe", [
    "-v",
    "error",
    "-count_frames",
    "-show_entries",
    "format=duration:stream=codec_type,codec_name,width,height,nb_read_frames",
    "-of",
    "json",
    path,
  ])
  const data = JSON.parse(stdout)
  const streams = data.streams || []
  const video = streams.find((stream) => stream.codec_type === "video")
  const audio = streams.find((stream) => stream.codec_type === "audio")
  return {
    duration: Number(data.format?.duration ?? NaN),
    width: video?.width ?? null,
    height: video?.height ?? null,
    frames: Number(video?.nb_read_frames ?? 0),
    hasAudio: Boolean(audio),
    audioCodec: audio?.codec_name ?? null,
    videoCodec: video?.codec_name ?? null,
  }
}