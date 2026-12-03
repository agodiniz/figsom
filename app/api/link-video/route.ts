import { NextResponse } from "next/server"
import { io } from "next/cache"
import { unstable_rethrow } from "next/navigation"
import { MAX_UPLOAD_BYTES } from "@/lib/constants"
import { findLinkVideos, LINK_USER_AGENT, LinkVideoError, type LinkCandidate } from "@/lib/link-video"
import { clientKey, rateLimit } from "@/lib/rate-limit"
import { safeErrorMessage } from "@/lib/sanitize"
import { parseVideoLink, pausedPlatformMessage, SITE_PAUSED_PLATFORMS, VIDEO_PLATFORM_NAME } from "@/lib/whatsapp-bot"

export const maxDuration = 60

/**
 * Busca o vídeo de um link de TikTok ou Instagram e repassa ao navegador, que corta e
 * enquadra como num upload. Nada é gravado: o arquivo passa direto em stream.
 */
export async function POST(request: Request) {
  await io()
  const limit = rateLimit(clientKey(request, "link-video"), 10, 10 * 60 * 1000)
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Muitos links seguidos. Espera uns minutos e tenta de novo." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    )
  }

  const body = (await request.json().catch(() => null)) as { url?: unknown } | null
  const link = typeof body?.url === "string" && body.url.length <= 2048 ? parseVideoLink(body.url) : null
  if (!link) {
    return NextResponse.json({ error: "Cole um link de vídeo do TikTok ou do Instagram." }, { status: 400 })
  }
  if (SITE_PAUSED_PLATFORMS.includes(link.platform)) {
    return NextResponse.json({ error: pausedPlatformMessage(link.platform) }, { status: 422 })
  }

  let tooBig = false
  try {
    for await (const candidate of findLinkVideos(link.url, link.platform, (m) => console.warn("link-video", m))) {
      const upstream = await open(candidate)
      if (upstream === "too-big") {
        tooBig = true
        continue
      }
      if (!upstream) continue
      return new NextResponse(capped(upstream.body!, MAX_UPLOAD_BYTES), {
        headers: {
          "Content-Type": "video/mp4",
          ...(upstream.headers.get("content-length")
            ? { "Content-Length": upstream.headers.get("content-length")! }
            : {}),
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      })
    }
  } catch (error) {
    unstable_rethrow(error)
    if (error instanceof LinkVideoError) return NextResponse.json({ error: error.message }, { status: 422 })
    console.error("link-video failed", safeErrorMessage(error))
  }

  if (tooBig) {
    return NextResponse.json({ error: "Esse vídeo passa de 100 MB. Tenta um vídeo mais curto." }, { status: 413 })
  }
  const hint =
    link.platform === "instagram"
      ? "Confira se o post é público (conta privada não dá)."
      : "Confira se o link está certo e o vídeo é público."
  return NextResponse.json(
    { error: `Não consegui pegar esse vídeo do ${VIDEO_PLATFORM_NAME[link.platform]}. ${hint}` },
    { status: 422 },
  )
}

async function open(candidate: LinkCandidate) {
  try {
    const response = await fetch(candidate.url, {
      headers: { "User-Agent": LINK_USER_AGENT, ...candidate.headers },
      redirect: "follow",
      signal: AbortSignal.timeout(45_000),
    })
    if (!response.ok || !response.body) return null
    if (new URL(response.url).protocol !== "https:") {
      await response.body.cancel()
      return null
    }
    const type = response.headers.get("content-type") ?? ""
    if (/text\/html|application\/json/.test(type)) {
      await response.body.cancel()
      return null
    }
    if (Number(response.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES) {
      await response.body.cancel()
      return "too-big" as const
    }
    return response
  } catch (error) {
    console.warn("link-video fetch failed", safeErrorMessage(error))
    return null
  }
}

/** Repassa o stream e corta se passar do limite (quando a origem não informa o tamanho). */
function capped(body: ReadableStream<Uint8Array>, max: number) {
  let total = 0
  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        total += chunk.byteLength
        if (total > max) {
          controller.error(new Error("grande demais"))
          return
        }
        controller.enqueue(chunk)
      },
    }),
  )
}
