import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { spawn } from "node:child_process"

export const TOOL_DIR = dirname(fileURLToPath(import.meta.url))
export const REPO_DIR = join(TOOL_DIR, "..", "..")
export const LIST_URL = "https://lovecell.com.br/com-som"
export const SITE = "https://lovecell.com.br"
export const MAX_SECONDS = 8
export const WHATSAPP_SECONDS = 5
export const MIN_SECONDS = 0.4

/** Mesmos slugs de lib/categories.ts. Um teste confere. */
export const CATEGORIAS = [
  "memes",
  "reacoes",
  "bom-dia",
  "amor",
  "futebol",
  "musica",
  "filmes-series",
  "desenhos",
  "animais",
  "outros",
]

export function saidaDir(argv = process.argv) {
  const flag = opcao(argv, "--saida")
  return flag ? flag : join(TOOL_DIR, "saida")
}

export function manifestPath(dir = saidaDir()) {
  return join(dir, "manifest.json")
}

export function opcao(argv, nome) {
  const i = argv.indexOf(nome)
  if (i === -1) return null
  const value = argv[i + 1]
  if (!value || value.startsWith("--")) return ""
  return value
}

export function temFlag(argv, nome) {
  return argv.includes(nome)
}

export function limiteDe(argv) {
  const raw = opcao(argv, "--limite")
  if (raw == null || raw === "") return null
  const n = Number(raw)
  if (!Number.isInteger(n) || n < 1) {
    throw new Error("--limite precisa ser um inteiro maior que zero.")
  }
  return n
}

export function pausaDe(argv) {
  const raw = opcao(argv, "--pausa")
  if (raw == null || raw === "") return 1200
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 0) throw new Error("--pausa precisa ser milissegundos.")
  return n
}

export function categoriaDe(argv, { obrigatorio = false } = {}) {
  const raw = opcao(argv, "--categoria")
  const slug = raw == null || raw === "" ? "outros" : raw
  if (!CATEGORIAS.includes(slug)) {
    throw new Error(`Categoria desconhecida: ${slug}. Use uma de: ${CATEGORIAS.join(", ")}.`)
  }
  if (obrigatorio && (raw == null || raw === "")) {
    throw new Error("Informe --categoria.")
  }
  return slug
}

export function carregarManifest(dir) {
  try {
    const data = JSON.parse(readFileSync(manifestPath(dir), "utf8"))
    if (!data || typeof data !== "object") throw new Error("manifest inválido")
    if (!Array.isArray(data.itens)) data.itens = []
    if (!Array.isArray(data.ids)) data.ids = []
    return data
  } catch (error) {
    if (error && error.code === "ENOENT") {
      return { origem: LIST_URL, atualizadoEm: null, total: 0, ids: [], itens: [] }
    }
    throw error
  }
}

export function gravarManifest(dir, manifest) {
  mkdirSync(dir, { recursive: true })
  manifest.atualizadoEm = new Date().toISOString()
  const path = manifestPath(dir)
  const tmp = `${path}.tmp`
  writeFileSync(tmp, `${JSON.stringify(manifest, null, 2)}\n`)
  renameSync(tmp, path)
}

export function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex")
}

export function sourceUrlDe(id) {
  return `${SITE}/figurinhas/${id}`
}

export function tituloLimpo(input) {
  if (typeof input !== "string") return null
  const cleaned = input.replace(/[\u0000-\u001F\u007F]/g, "").replace(/[<>]/g, "").trim()
  if (!cleaned) return null
  return Array.from(cleaned).slice(0, 80).join("")
}

export function dormir(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export function executar(cmd, args, { timeoutMs = 120_000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] })
    const out = []
    const err = []
    const timer = setTimeout(() => {
      child.kill("SIGKILL")
      reject(new Error(`${cmd} passou de ${timeoutMs} ms`))
    }, timeoutMs)
    child.stdout.on("data", (chunk) => out.push(chunk))
    child.stderr.on("data", (chunk) => err.push(chunk))
    child.on("error", (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on("close", (code) => {
      clearTimeout(timer)
      const stdout = Buffer.concat(out).toString("utf8")
      const stderr = Buffer.concat(err).toString("utf8")
      if (code !== 0) {
        reject(new Error(`${cmd} saiu com ${code}: ${stderr.slice(-800) || stdout.slice(-400)}`))
        return
      }
      resolve({ stdout, stderr })
    })
  })
}

export function redact(text) {
  return String(text).replace(/postgres(?:ql)?:\/\/\S+/gi, "postgresql://redacted")
}

/** Carrega .env do repositório sem substituir o que já está no ambiente. */
export function carregarEnv() {
  for (const name of [".env", ".env.local"]) {
    let text = ""
    try {
      text = readFileSync(join(REPO_DIR, name), "utf8")
    } catch {
      continue
    }
    for (const line of text.split("\n")) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith("#")) continue
      const eq = trimmed.indexOf("=")
      if (eq === -1) continue
      const key = trimmed.slice(0, eq).trim()
      let value = trimmed.slice(eq + 1).trim()
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1)
      }
      if (!process.env[key]) process.env[key] = value
    }
  }
}

/**
 * Saída de `webpmux -info`. A duração de cada quadro vem em milissegundos.
 * O ffmpeg deste ambiente não decodifica esse WebP animado.
 */
export function parseWebpmuxInfo(text) {
  const canvas = text.match(/Canvas size:\s*(\d+)\s*x\s*(\d+)/i)
  const frames = []
  for (const line of text.split("\n")) {
    const match = line.match(
      /^\s*(\d+):\s+(\d+)\s+(\d+)\s+\S+\s+(-?\d+)\s+(-?\d+)\s+(\d+)\s+/,
    )
    if (!match) continue
    frames.push({
      index: Number(match[1]),
      width: Number(match[2]),
      height: Number(match[3]),
      durationMs: Number(match[6]),
    })
  }
  if (!frames.length && canvas) {
    frames.push({
      index: 1,
      width: Number(canvas[1]),
      height: Number(canvas[2]),
      durationMs: 100,
    })
  }
  return {
    width: canvas ? Number(canvas[1]) : null,
    height: canvas ? Number(canvas[2]) : null,
    frames,
  }
}

/** Lista ffconcat que repete a animação até cobrir `targetSec`. */
export function montarConcat(frames, targetSec) {
  if (!frames.length) throw new Error("A animação não tem quadros.")
  if (!(targetSec > 0)) throw new Error("A duração alvo precisa ser positiva.")
  const lines = ["ffconcat version 1.0"]
  let acc = 0
  let guard = 0
  while (acc < targetSec - 0.0005 && guard < 100_000) {
    for (const frame of frames) {
      const slice = Math.min((frame.durationMs > 0 ? frame.durationMs : 100) / 1000, targetSec - acc)
      if (slice <= 0.0005) break
      lines.push(`file '${String(frame.path).replaceAll("'", "'\\''")}'`)
      lines.push(`duration ${slice.toFixed(3)}`)
      acc += slice
      guard += 1
      if (acc >= targetSec - 0.0005) break
    }
  }
  const last = frames[frames.length - 1].path
  lines.push(`file '${String(last).replaceAll("'", "'\\''")}'`)
  return `${lines.join("\n")}\n`
}

export function alvoSegundos(audioSec) {
  if (!Number.isFinite(audioSec) || audioSec <= 0) return MIN_SECONDS
  return Math.min(Math.max(audioSec, MIN_SECONDS), MAX_SECONDS)
}
