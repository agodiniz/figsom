/**
 * Descobre o arquivo de vídeo por trás de um link de TikTok, Instagram ou YouTube (só no servidor).
 *
 * Fontes adaptadas de bot/src/link-download.ts, que vem de
 * https://github.com/coelhobugado/whatsapp-figurinhas-com-som (MIT, ver bot/NOTICE.md).
 * Esses scrapers quebram de vez em quando, então cada plataforma tenta mais de uma fonte.
 */
import type { VideoPlatform } from "@/lib/whatsapp-bot"
import { ytDlpVideo } from "@/lib/yt-dlp"

export const LINK_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"

export type LinkCandidate = { url: string; title?: string; headers?: Record<string, string> }

/** Erro com mensagem pronta para mostrar ao usuário. */
export class LinkVideoError extends Error {}

type Source = { name: string; timeoutMs?: number; resolve: (link: string) => Promise<LinkCandidate[]> }

/** Só HTTPS: o endereço vem de um scraper e o servidor vai buscá-lo. */
const httpsOnly = (urls: (string | undefined | null)[]) =>
  urls.filter((u): u is string => typeof u === "string" && /^https:\/\//i.test(u))

export function youtubeId(url: string) {
  return /(?:v=|youtu\.be\/|shorts\/|live\/|embed\/)([\w-]{11})/.exec(url)?.[1]
}

const SOURCES: Record<VideoPlatform, Source[]> = {
  tiktok: [
    {
      name: "tiktok-api-dl v1",
      async resolve(link) {
        const { default: tt } = await import("@tobyg74/tiktok-api-dl")
        const r = await tt.Downloader(link, { version: "v1" })
        if (r.status !== "success" || !r.result) throw new Error(r.message ?? "sem resultado")
        if (r.result.type === "image") throw new LinkVideoError("Esse TikTok é um post de fotos, não um vídeo.")
        return httpsOnly(r.result.video?.playAddr ?? []).map((url) => ({
          url,
          title: r.result?.desc,
          headers: { Referer: "https://www.tiktok.com/" },
        }))
      },
    },
    {
      name: "tiktok-api-dl v2",
      async resolve(link) {
        const { default: tt } = await import("@tobyg74/tiktok-api-dl")
        const r = await tt.Downloader(link, { version: "v2" })
        if (r.status !== "success" || !r.result) throw new Error(r.message ?? "sem resultado")
        return httpsOnly(r.result.video?.playAddr ?? []).map((url) => ({ url, title: r.result?.desc }))
      },
    },
  ],
  instagram: [
    {
      // O Instagram recusa (401) a consulta do instagram-url-direct desde 2026; o yt-dlp ainda passa.
      name: "yt-dlp",
      timeoutMs: 42_000,
      async resolve(link) {
        const video = await ytDlpVideo(link, 40_000)
        return httpsOnly([video.url]).map((url) => ({ url, title: video.title, headers: video.headers }))
      },
    },
    {
      name: "instagram-url-direct",
      async resolve(link) {
        const { instagramGetUrl } = await import("instagram-url-direct")
        const r = await instagramGetUrl(link, { retries: 1, delay: 500 })
        const videos = r.media_details.filter((m) => m.type === "video").map((m) => m.url)
        if (!videos.length && r.media_details.length) {
          throw new LinkVideoError("Esse post do Instagram só tem fotos, não um vídeo.")
        }
        return httpsOnly(videos).map((url) => ({ url, title: r.post_info?.caption }))
      },
    },
  ],
  youtube: [
    {
      // Cliente ANDROID: MP4 com vídeo e áudio juntos (360p), sem decifrar assinatura.
      name: "youtubei.js",
      async resolve(link) {
        const id = youtubeId(link)
        if (!id) throw new LinkVideoError("Não reconheci esse link do YouTube.")
        const { Innertube, Log } = await import("youtubei.js")
        Log.setLevel(Log.Level.NONE)
        const reasons: string[] = []
        // O YouTube recusa algumas sessões de servidor: se a primeira falhar, tenta com outra, gerada aqui.
        for (const generate_session_locally of [false, true]) {
          const info = await Innertube.create({ retrieve_player: false, generate_session_locally })
            .then((yt) => yt.getBasicInfo(id, { client: "ANDROID" }))
            .catch((error: unknown) => void reasons.push(error instanceof Error ? error.message : String(error)))
          const formats = (info?.streaming_data?.formats ?? []).filter(
            (f) => f.url && f.has_audio !== false && f.mime_type?.startsWith("video/mp4"),
          )
          if (formats.length) {
            return httpsOnly(formats.map((f) => f.url)).map((url) => ({ url, title: info?.basic_info.title }))
          }
          const status = info?.playability_status
          if (status) reasons.push([status.status, status.reason].filter(Boolean).join(" "))
        }
        throw new Error(`nenhum formato com áudio (${reasons.join("; ")})`)
      },
    },
    {
      name: "yt-dlp",
      timeoutMs: 42_000,
      async resolve(link) {
        // Só MP4 direto: uma playlist HLS não serve para repassar em stream.
        const video = await ytDlpVideo(link, 40_000, "b[ext=mp4][protocol=https]")
        return httpsOnly([video.url]).map((url) => ({ url, title: video.title, headers: video.headers }))
      },
    },
  ],
}

function withTimeout<T>(work: Promise<T>, ms: number, label: string) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label}: tempo esgotado`)), ms)
  })
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer))
}

/**
 * Motivo curto da falha de uma fonte, para o PostHog: só códigos, nunca a mensagem inteira (ela pode trazer o link).
 * Os logs da Vercel duram pouco, então é por aqui que dá para ver por que o Instagram ou o TikTok falharam.
 */
export function failureReason(error: unknown): string {
  if (error instanceof LinkVideoError) return /foto/i.test(error.message) ? "fotos" : "recusado_usuario"
  const message = error instanceof Error ? error.message : String(error)
  if (/tempo esgotado|timed? ?out|ETIMEDOUT/i.test(message)) return "tempo"
  if (/não está instalado|ENOENT/i.test(message)) return "sem_ytdlp"
  if (/\b(?:401|403)\b|login|log in|sign in|rate-?limit|\b429\b|blocked|forbidden/i.test(message)) return "bloqueado"
  if (/private|privad|not available|unavailable|removed|\b404\b|not found/i.test(message)) return "indisponivel"
  if (/sem resultado|no video|nenhum formato|no formats?/i.test(message)) return "sem_video"
  return "erro"
}

/**
 * Tenta as fontes em ordem e devolve os endereços de vídeo achados (até 3 por fonte). `onFail` recebe cada fonte que
 * falhou ou não achou vídeo, com o motivo em código (failureReason).
 */
export async function* findLinkVideos(
  url: string,
  platform: VideoPlatform,
  log: (message: string) => void = () => {},
  onFail: (source: string, reason: string) => void = () => {},
): AsyncGenerator<LinkCandidate> {
  let userError: LinkVideoError | undefined
  for (const source of SOURCES[platform]) {
    try {
      const candidates = await withTimeout(source.resolve(url), source.timeoutMs ?? 25_000, source.name)
      if (!candidates.length) onFail(source.name, "sem_video")
      for (const candidate of candidates.slice(0, 3)) yield candidate
    } catch (error) {
      onFail(source.name, failureReason(error))
      if (error instanceof LinkVideoError) userError ??= error
      else log(`${source.name} falhou: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  if (userError) throw userError
}
