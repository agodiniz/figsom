/**
 * yt-dlp no servidor: hoje é o único jeito que acha o vídeo de posts públicos do Instagram sem login,
 * e a reserva quando o YouTube recusa o youtubei.js.
 * O build baixa o binário em bin/yt-dlp (scripts/fetch-yt-dlp.mjs). YTDLP_PATH troca o caminho.
 */
import { execFile } from "node:child_process"
import { constants } from "node:fs"
import { access, chmod, copyFile } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

let found: Promise<string | null> | undefined

async function locate() {
  if (process.env.YTDLP_PATH) return process.env.YTDLP_PATH
  const bundled = join(process.cwd(), "bin", "yt-dlp")
  try {
    await access(bundled, constants.X_OK)
    return bundled
  } catch {}
  // A função da Vercel pode perder o bit de execução: copia para /tmp e marca de novo.
  try {
    await access(bundled, constants.R_OK)
    const copy = join(tmpdir(), "yt-dlp")
    await copyFile(bundled, copy)
    await chmod(copy, 0o755)
    return copy
  } catch {
    return null
  }
}

export function ytDlpPath() {
  found ??= locate()
  return found
}

export type YtDlpVideo = { url: string; title?: string; headers: Record<string, string> }

/** Pede ao yt-dlp o endereço de um MP4 com vídeo e som juntos, sem baixar nada. */
export async function ytDlpVideo(link: string, timeoutMs = 40_000, format = "b[ext=mp4]/b"): Promise<YtDlpVideo> {
  const bin = await ytDlpPath()
  if (!bin) throw new Error("yt-dlp não está instalado")
  const args = [
    "--ignore-config",
    "--no-playlist",
    "--no-warnings",
    "--no-cache-dir",
    // Sem um runtime JS, o yt-dlp não acha os formatos do YouTube com vídeo e som juntos.
    "--js-runtimes",
    `node:${process.execPath}`,
    "-f",
    format,
    "-j",
    "--",
    link,
  ]
  const stdout = await new Promise<string>((resolve, reject) =>
    execFile(
      bin,
      args,
      {
        timeout: timeoutMs,
        killSignal: "SIGKILL",
        maxBuffer: 16 * 1024 * 1024,
        env: { ...process.env, HOME: tmpdir(), XDG_CACHE_HOME: tmpdir() },
      },
      (error, out, stderr) =>
        error ? reject(new Error(String(stderr || error.message).trim().slice(-300))) : resolve(out),
    ),
  )
  const info = JSON.parse(stdout) as {
    url?: string
    title?: string
    description?: string
    http_headers?: Record<string, unknown>
  }
  if (!info.url) throw new Error("yt-dlp não devolveu um endereço")
  const headers: Record<string, string> = {}
  for (const [key, value] of Object.entries(info.http_headers ?? {})) {
    if (typeof value === "string") headers[key] = value
  }
  return { url: info.url, title: info.description || info.title, headers }
}
