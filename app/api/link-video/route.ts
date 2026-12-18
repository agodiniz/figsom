import { NextResponse } from "next/server"
import { io } from "next/cache"
import { unstable_rethrow } from "next/navigation"
import { appConfig } from "@/lib/app-config"
import { takeCardLink } from "@/lib/cards"
import { isUuid } from "@/lib/pack-rules"
import { getCurrentUser } from "@/lib/auth"
import { MAX_UPLOAD_BYTES } from "@/lib/constants"
import { creditBalance } from "@/lib/credits"
import { DEVICE_COOKIE, newDevice, readDevice, takeLink, type LinkSlot } from "@/lib/link-quota"
import { planStatus } from "@/lib/plan"
import { phoneStatus } from "@/lib/phone-confirmation"
import { clientAddress } from "@/lib/rate-limit"
import { findLinkVideos, LINK_USER_AGENT, LinkVideoError, type LinkCandidate } from "@/lib/link-video"
import { blockBots } from "@/lib/bot-check"
import { safeErrorMessage } from "@/lib/sanitize"
import { limitRequest } from "@/lib/shared-rate-limit"
import { safeFetch } from "@/lib/safe-fetch"
import { parseVideoLink, pausedPlatformMessage, SITE_PAUSED_PLATFORMS, VIDEO_PLATFORM_NAME } from "@/lib/whatsapp-bot"

export const maxDuration = 60

/**
 * Busca o vídeo de um link de TikTok ou Instagram e repassa ao navegador, que corta e
 * enquadra como num upload. Nada é gravado: o arquivo passa direto em stream.
 *
 * Criar a partir de link tem um limite por dia (app_config: links_dia_*), menos para quem tem créditos. Só conta o que
 * dá certo: link inválido nem chega à contagem, e a vaga volta quando nenhuma fonte entrega o vídeo.
 */
export async function POST(request: Request) {
  await io()
  const limited = await limitRequest(request, "link-video", 10, 10 * 60 * 1000, {
    message: "Muitos links seguidos. Espera uns minutos e tenta de novo.",
  })
  if (limited) return limited
  const bot = await blockBots()
  if (bot) return bot

  const body = (await request.json().catch(() => null)) as { url?: unknown; cartao?: unknown } | null
  const link = typeof body?.url === "string" && body.url.length <= 2048 ? parseVideoLink(body.url) : null
  if (!link) {
    return NextResponse.json({ error: "Cole um link de vídeo do TikTok ou do Instagram." }, { status: 400 })
  }
  if (SITE_PAUSED_PLATFORMS.includes(link.platform)) {
    return NextResponse.json({ error: pausedPlatformMessage(link.platform) }, { status: 422 })
  }

  const quota = body?.cartao === undefined ? await reserve(request) : await reserveForCard(request, body.cartao)
  if (!quota.ok) return quota.response

  let tooBig = false
  // Por que cada fonte falhou, em códigos ("yt-dlp:bloqueado"). Vai na resposta e o navegador manda no link_falhou.
  const failures: string[] = []
  const motivo = () => failures.slice(0, 6).join("|") || "sem_fonte"
  const fail = (source: string, reason: string) => void failures.push(`${source}:${reason}`)
  try {
    for await (const candidate of findLinkVideos(link.url, link.platform, (m) => console.warn("link-video", m), fail)) {
      const upstream = await open(candidate)
      if (upstream === "too-big") {
        tooBig = true
        continue
      }
      if (typeof upstream === "string") {
        fail("download", upstream)
        continue
      }
      return quota.cookie(new NextResponse(capped(upstream.body!, MAX_UPLOAD_BYTES), {
        headers: {
          "Content-Type": "video/mp4",
          ...(upstream.headers.get("content-length")
            ? { "Content-Length": upstream.headers.get("content-length")! }
            : {}),
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      }))
    }
  } catch (error) {
    unstable_rethrow(error)
    if (error instanceof LinkVideoError) {
      await quota.release()
      return quota.cookie(NextResponse.json({ error: error.message, motivo: motivo() }, { status: 422 }))
    }
    console.error("link-video failed", safeErrorMessage(error))
  }

  await quota.release()
  if (tooBig) {
    return quota.cookie(
      NextResponse.json({ error: "Esse vídeo passa de 100 MB. Tenta um vídeo mais curto." }, { status: 413 }),
    )
  }
  const hint =
    link.platform === "instagram"
      ? "Confira se o post é público (conta privada não dá)."
      : "Confira se o link está certo e o vídeo é público."
  return quota.cookie(
    NextResponse.json(
      { error: `Não consegui pegar esse vídeo do ${VIDEO_PLATFORM_NAME[link.platform]}. ${hint}`, motivo: motivo() },
      { status: 422 },
    ),
  )
}

/**
 * Reserva a criação de hoje. Com conta, conta por conta; sem conta, por aparelho (cookie assinado) e, por baixo, por
 * IP, que é o que segura quem apaga o cookie. Conta sem o WhatsApp confirmado também entra no teto por IP, para que
 * criar contas não vire um jeito de passar do limite.
 */
async function reserve(request: Request) {
  const user = await getCurrentUser(request.headers)
  const { links } = await appConfig()
  const subjects: { subject: string; max: number }[] = []
  let fresh: string | null = null
  let max: number
  let plan = false
  const address = `ip:${clientAddress(request.headers)}`

  if (user) {
    const [status, phone, balance] = await Promise.all([
      planStatus(user.id).catch(() => null),
      phoneStatus(user.id).catch(() => null),
      creditBalance(user.id).catch(() => 0),
    ])
    // Quem tem créditos cria por link sem limite do dia (o limite de rajada lá em cima continua valendo).
    if (balance > 0) return { ok: true as const, release: async () => {}, cookie: (response: NextResponse) => response }
    plan = Boolean(status?.active)
    max = plan ? links.plano : links.comConta
    subjects.push({ subject: `user:${user.id}`, max })
    // O teto de quem não confirmou é o maior entre o da conta e o do IP, para uma casa com várias pessoas.
    if (!plan && !phone?.verified) subjects.push({ subject: address, max: Math.max(links.ipSemConta, max) })
  } else {
    let device = readDevice(request.headers.get("cookie"))
    if (!device) {
      const created = newDevice()
      device = created.id
      fresh = created.cookie
    }
    max = links.semConta
    subjects.push({ subject: `aparelho:${device}`, max }, { subject: address, max: links.ipSemConta })
  }

  const cookie = (response: NextResponse) => {
    if (fresh) setDevice(response, fresh)
    return response
  }

  const taken: Extract<LinkSlot, { ok: true }>[] = []
  const release = async () => {
    await Promise.all(taken.map((slot) => slot.release()))
  }
  for (const { subject, max: limit } of subjects) {
    const slot = await takeLink(subject, limit)
    if (slot.ok) {
      taken.push(slot)
      continue
    }
    await release()
    const error = plan
      ? "Você chegou ao limite de uso justo de hoje. Amanhã libera de novo. Enviar um vídeo do celular continua sem limite."
      : "Você já criou a partir de link hoje o quanto dava. Envie o vídeo da galeria, que não tem limite, ou volte amanhã."
    return {
      ok: false as const,
      response: cookie(
        NextResponse.json({ error, limite: true, temConta: Boolean(user), plano: plan, usados: max }, { status: 429 }),
      ),
    }
  }
  return { ok: true as const, release, cookie }
}

/** Links por dia no cartão antes de pagar: por conta ou aparelho e, por baixo, por IP. */
const CARD_FREE_LINKS = 10
const CARD_FREE_LINKS_IP = 30

/**
 * Busca de dentro do cartão: não toca a cota diária de criação. Cartão pago usa o teto dele; antes de pagar, um teto
 * próprio do dia, com ou sem conta.
 */
async function reserveForCard(request: Request, cardId: unknown) {
  const user = await getCurrentUser(request.headers)
  const paid = user && isUuid(cardId) ? await takeCardLink(user.id, cardId).catch(() => null) : null
  if (paid) return { ok: true as const, release: paid, cookie: (response: NextResponse) => response }

  let device = user ? null : readDevice(request.headers.get("cookie"))
  let fresh: string | null = null
  if (!user && !device) {
    const created = newDevice()
    device = created.id
    fresh = created.cookie
  }
  const cookie = (response: NextResponse) => {
    if (fresh) setDevice(response, fresh)
    return response
  }
  const taken: Extract<LinkSlot, { ok: true }>[] = []
  const release = async () => {
    await Promise.all(taken.map((slot) => slot.release()))
  }
  for (const [subject, max] of [
    [user ? `cartao-user:${user.id}` : `cartao-aparelho:${device}`, CARD_FREE_LINKS],
    [`cartao-ip:${clientAddress(request.headers)}`, CARD_FREE_LINKS_IP],
  ] as const) {
    const slot = await takeLink(subject, max)
    if (slot.ok) {
      taken.push(slot)
      continue
    }
    await release()
    return {
      ok: false as const,
      response: cookie(
        NextResponse.json(
          { error: "Você chegou ao limite de links de hoje. Envie o vídeo da galeria, que não tem limite." },
          { status: 429 },
        ),
      ),
    }
  }
  return { ok: true as const, release, cookie }
}

function setDevice(response: NextResponse, value: string) {
  response.cookies.set(DEVICE_COOKIE, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 365 * 24 * 60 * 60,
  })
}

/** O vídeo em stream, "too-big", ou o motivo da falha em código ("http_403", "html", "rede"). */
async function open(candidate: LinkCandidate) {
  try {
    const response = await safeFetch(candidate.url, {
      headers: { "User-Agent": LINK_USER_AGENT, ...candidate.headers },
      signal: AbortSignal.timeout(45_000),
    })
    if (!response.ok || !response.body) {
      await response.body?.cancel()
      return `http_${response.status}`
    }
    const type = response.headers.get("content-type") ?? ""
    if (/text\/html|application\/json/.test(type)) {
      await response.body.cancel()
      return "html"
    }
    if (Number(response.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES) {
      await response.body.cancel()
      return "too-big" as const
    }
    return response
  } catch (error) {
    console.warn("link-video fetch failed", safeErrorMessage(error))
    return "rede"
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
