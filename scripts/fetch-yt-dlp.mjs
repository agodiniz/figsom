// Baixa o yt-dlp para Linux (versão fixa, hash conferido) para o servidor buscar vídeos do Instagram.
// Roda no build. Fora do Linux x64 não faz nada: no Mac, use YTDLP_PATH apontando para um yt-dlp local.
// Uso: node scripts/fetch-yt-dlp.mjs <destino>
import { createHash } from "node:crypto"
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises"
import { dirname } from "node:path"

const VERSION = "2026.11.23"
const SHA256 = "249ddb058234276bc449b9cd9492aad9f133bda5923c61a9e39983ae114ef17d"
const URL = `https://github.com/yt-dlp/yt-dlp/releases/download/${VERSION}/yt-dlp_linux`

const target = process.argv[2] ?? "bin/yt-dlp"
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex")

if (process.platform !== "linux" || process.arch !== "x64") {
  console.log(`yt-dlp: pulei (${process.platform}/${process.arch}, só baixo no Linux x64)`)
  process.exit(0)
}

const current = await readFile(target).catch(() => null)
if (current && sha(current) === SHA256) {
  console.log(`yt-dlp ${VERSION} já está em ${target}`)
  process.exit(0)
}

let bytes
try {
  const response = await fetch(URL, { redirect: "follow", signal: AbortSignal.timeout(120_000) })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  bytes = Buffer.from(await response.arrayBuffer())
} catch (error) {
  // Sem o binário o resto do site funciona; só os links do Instagram falham.
  console.warn(`yt-dlp: não consegui baixar (${error.message}). Links do Instagram vão falhar.`)
  process.exit(0)
}

if (sha(bytes) !== SHA256) {
  console.error(`yt-dlp: hash não confere (${sha(bytes)}). Não vou usar esse arquivo.`)
  process.exit(1)
}

await mkdir(dirname(target), { recursive: true })
await writeFile(target, bytes)
await chmod(target, 0o755)
console.log(`yt-dlp ${VERSION} salvo em ${target}`)
