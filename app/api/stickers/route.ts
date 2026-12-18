import { NextResponse } from "next/server"
import { io, revalidatePath, revalidateTag } from "next/cache"
import { RANKING_TAG } from "@/lib/ranking"
import { getCurrentUser } from "@/lib/auth"
import { getSql } from "@/lib/db"
import { authorKey, posthogVisitor, trackFeedServer } from "@/lib/analytics-server"
import { hashStickerClaim, newStickerClaim } from "@/lib/login-request"
import { whatsappEntryEnabled } from "@/lib/whatsapp-entry"
import { videoOrigin } from "@/lib/analytics-shared"
import { deleteFile, putFile, storageConfigured } from "@/lib/storage"
import { blockBots } from "@/lib/bot-check"
import { forgetOldPublisherAddresses, publisherAddress } from "@/lib/publish-log"
import { limitRequest } from "@/lib/shared-rate-limit"
import { isValidTitle, safeErrorMessage, sanitizeTitle, TITLE_REQUIRED_MESSAGE } from "@/lib/sanitize"
import { addCardSticker, openCard } from "@/lib/cards"
import { isCategory } from "@/lib/categories"
import { normalizeLink, searchFilters } from "@/lib/search-link"
import { parseVideoLink } from "@/lib/whatsapp-bot"
import { isUuid } from "@/lib/pack-rules"
import { listCreatorStickers, listStickers } from "@/lib/stickers"
import { normalizeHandle } from "@/lib/profiles"
import { normalizeTag } from "@/lib/tags"
import { getPublicProfile } from "@/lib/profiles-db"
import { readFeedViewer } from "@/lib/seen-stickers-server"
import { parseVisibility } from "@/lib/visibility"
import { validateSticker } from "@/lib/validate-sticker"
import { DURATION_TOLERANCE_SECONDS, MAX_PUBLISH_THUMB_BYTES, MAX_PUBLISH_VIDEO_BYTES } from "@/lib/constants"
import { WHATSAPP_STICKER_SECONDS } from "@/lib/sticker-versions"

export const maxDuration = 60

/** Publicações por IP. Sem conta é menos: é onde o abuso anônimo aparece primeiro. */
const PUBLISH_LIMITS = {
  account: { perTenMinutes: 8, perDay: 40 },
  anonymous: { perTenMinutes: 4, perDay: 15 },
}

const BODY_LIMIT = MAX_PUBLISH_VIDEO_BYTES * 3 + MAX_PUBLISH_THUMB_BYTES + 64_000

export async function GET(request: Request) {
  await io()
  // Contra quem tenta copiar o acervo inteiro: limite que vale para todas as instâncias e BotID.
  const blocked =
    (await limitRequest(request, "gallery", 60, 60 * 1000, {
      message: "Calma aí. Espera um pouco antes de atualizar o feed.",
    })) ??
    (await limitRequest(request, "gallery-hour", 600, 60 * 60 * 1000, {
      message: "Calma aí. Espera um pouco antes de atualizar o feed.",
    })) ??
    (await blockBots())
  if (blocked) return blocked
  const params = new URL(request.url).searchParams
  // Perfil da casa (casa=1): as publicadas pelo coletor, das mais novas.
  if (params.get("casa") === "1") {
    const viewer = (await getCurrentUser(request.headers))?.id ?? null
    return NextResponse.json(await listCreatorStickers({ house: true }, viewer, params.get("cursor")))
  }
  // Aba "Seguindo" (seguindo=1) e página do perfil (perfil=<apelido>): as mais novas primeiro, só de quem tem perfil.
  const handle = normalizeHandle(params.get("perfil"))
  if (params.get("seguindo") === "1" || handle) {
    const viewer = (await getCurrentUser(request.headers))?.id ?? null
    if (handle) {
      const profile = await getPublicProfile(handle, viewer).catch(() => null)
      if (!profile) return NextResponse.json({ error: "Esse perfil não existe." }, { status: 404 })
      return NextResponse.json(await listCreatorStickers({ ownerId: profile.userId }, viewer, params.get("cursor")))
    }
    if (!viewer) return NextResponse.json({ error: "Entre na sua conta para ver quem você segue." }, { status: 401 })
    return NextResponse.json(await listCreatorStickers({ followerId: viewer }, viewer, params.get("cursor")))
  }
  const category = params.get("categoria")
  const { search, sourceLink } = searchFilters(params.get("q"), new URL(request.url).hostname)
  const gallery = await listStickers({
    search,
    sourceLink,
    category: isCategory(category) ? category : null,
    tag: normalizeTag(params.get("tag")),
    cursor: params.get("cursor"),
    ...(await readFeedViewer()),
  })
  return NextResponse.json(gallery)
}

export async function POST(request: Request) {
  await io()
  // Publicar não pede conta, mas sem conta o limite é menor. O limite por IP vale para todas as
  // instâncias, há um teto diário e robô não publica (BotID).
  const user = await getCurrentUser(request.headers)
  // O cartão de Natal pede várias figurinhas seguidas, antes da conta: usa o teto de quem tem conta.
  const limits = user || new URL(request.url).searchParams.has("cartao") ? PUBLISH_LIMITS.account : PUBLISH_LIMITS.anonymous
  const limited =
    (await limitRequest(request, "publish", limits.perTenMinutes, 10 * 60 * 1000, {
      message: "Calma aí. Espera um pouco antes de publicar de novo.",
    })) ??
    (await limitRequest(request, "publish-day", limits.perDay, 24 * 60 * 60 * 1000, {
      message: user
        ? "Você já publicou muitas figurinhas hoje. Volta amanhã."
        : "Você já publicou muitas figurinhas hoje. Entre na sua conta para publicar mais.",
    })) ??
    (await blockBots())
  if (limited) return limited

  const contentLength = Number(request.headers.get("content-length") || "0")
  if (contentLength > BODY_LIMIT) {
    return NextResponse.json(
      { error: "A figurinha ficou pesada demais para enviar." },
      { status: 413 },
    )
  }

  if (!storageConfigured() || !getSql()) {
    return NextResponse.json(
      {
        error: "Publicação ainda não está configurada. Você pode baixar a figurinha mesmo assim.",
        code: "not_configured",
      },
      { status: 503 },
    )
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ error: "Não consegui ler o envio." }, { status: 400 })
  }

  const video = form.get("video")
  const thumbnail = form.get("thumbnail")
  if (!(video instanceof File) || !(thumbnail instanceof File)) {
    return NextResponse.json({ error: "Faltou o vídeo ou a capa." }, { status: 400 })
  }
  if (video.size > MAX_PUBLISH_VIDEO_BYTES || thumbnail.size > MAX_PUBLISH_THUMB_BYTES) {
    return NextResponse.json(
      { error: "A figurinha ficou pesada demais. Encurta o trecho e tenta de novo." },
      { status: 413 },
    )
  }
  if (video.type && video.type !== "video/mp4" && video.type !== "application/octet-stream") {
    return NextResponse.json({ error: "A figurinha precisa ser um MP4." }, { status: 415 })
  }
  if (
    thumbnail.type &&
    thumbnail.type !== "image/jpeg" &&
    thumbnail.type !== "application/octet-stream"
  ) {
    return NextResponse.json({ error: "A capa precisa ser uma imagem JPEG." }, { status: 415 })
  }

  const videoBytes = new Uint8Array(await video.arrayBuffer())
  const thumbBytes = new Uint8Array(await thumbnail.arrayBuffer())
  const validated = validateSticker(videoBytes, thumbBytes)
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  const whatsappField = form.get("whatsapp")
  let whatsappBytes = videoBytes
  let separateWhatsapp = false
  if (whatsappField instanceof File) {
    if (whatsappField.size > MAX_PUBLISH_VIDEO_BYTES) {
      return NextResponse.json({ error: "A versão do WhatsApp ficou pesada demais." }, { status: 413 })
    }
    if (
      whatsappField.type &&
      whatsappField.type !== "video/mp4" &&
      whatsappField.type !== "application/octet-stream"
    ) {
      return NextResponse.json({ error: "A versão do WhatsApp precisa ser um MP4." }, { status: 415 })
    }
    whatsappBytes = new Uint8Array(await whatsappField.arrayBuffer())
    const whatsappCheck = validateSticker(whatsappBytes, thumbBytes, {
      maxDuration: WHATSAPP_STICKER_SECONDS,
    })
    if (!whatsappCheck.ok) {
      return NextResponse.json({ error: whatsappCheck.error }, { status: 400 })
    }
    separateWhatsapp = true
  } else if (validated.duration > WHATSAPP_STICKER_SECONDS + DURATION_TOLERANCE_SECONDS) {
    return NextResponse.json(
      { error: "A versão do WhatsApp precisa ter no máximo 5 segundos." },
      { status: 400 },
    )
  }

  // Cópia com selo do MP4 do WhatsApp (lib/mp4-seal.ts). É opcional: se vier estragada, a figurinha sai sem ela.
  const sealedField = form.get("selo")
  let sealedBytes: Uint8Array | null = null
  if (
    sealedField instanceof File &&
    sealedField.size <= MAX_PUBLISH_VIDEO_BYTES &&
    (!sealedField.type || sealedField.type === "video/mp4" || sealedField.type === "application/octet-stream")
  ) {
    const bytes = new Uint8Array(await sealedField.arrayBuffer())
    if (validateSticker(bytes, thumbBytes, { maxDuration: WHATSAPP_STICKER_SECONDS }).ok) sealedBytes = bytes
  }

  // Feita dentro do cartão de Natal: sempre privada. Criar é livre; conta e Pix só são pedidos para gerar o link.
  const cardField = form.get("cartao")
  const forCard = cardField !== null
  const cardId = forCard && user ? ((await openCard(user.id, cardField).catch(() => null))?.id ?? null) : null

  const title = sanitizeTitle(form.get("title"))
  if (!isValidTitle(title)) {
    return NextResponse.json({ error: TITLE_REQUIRED_MESSAGE }, { status: 400 })
  }
  const category = form.get("category")
  if (!isCategory(category)) {
    return NextResponse.json(
      { error: category ? "Essa categoria não existe." : "Escolha uma categoria para a figurinha." },
      { status: 400 },
    )
  }
  const visibility = parseVisibility(form.get("visibility"))
  if (!visibility) {
    return NextResponse.json({ error: "Escolha se a figurinha é pública ou privada." }, { status: 400 })
  }
  const isPrivate = visibility === "privada" || forCard
  // Privada é só com conta: sem dona, ela não abre para ninguém, nem depois do cadastro.
  // Exceção: a figurinha de um cartão feita antes da conta, que se reivindica com o segredo (claim) ao entrar.
  if (isPrivate && !user && !forCard) {
    return NextResponse.json({ error: "Figurinha privada é só para quem tem conta." }, { status: 400 })
  }
  // Id do envio, escolhido pelo aparelho: a fila offline tenta de novo sem saber se a primeira chegou.
  const submission = form.get("envio")
  if (submission !== null && (typeof submission !== "string" || !isUuid(submission))) {
    return NextResponse.json({ error: "Envio inválido." }, { status: 400 })
  }
  const sourceHash = submission ? `envio:${submission}` : null
  // Só link de vídeo que o site aceita (TikTok, Instagram...); outra coisa é ignorada, sem recusar a figurinha.
  const originField = form.get("origem")
  const origin = typeof originField === "string" && originField.length <= 500 ? parseVideoLink(originField) : null
  const originLink = origin ? normalizeLink(origin.url) || null : null
  // Criar não pede conta; quem está conectado vira dono e acha a figurinha em "Minhas figurinhas".
  const id = crypto.randomUUID()
  const sql = getSql()
  if (!storageConfigured() || !sql) {
    return NextResponse.json(
      {
        error: "Publicação ainda não está configurada. Você pode baixar a figurinha mesmo assim.",
        code: "not_configured",
      },
      { status: 503 },
    )
  }

  if (sourceHash) {
    try {
      const sent = await sql`SELECT id FROM stickers WHERE "sourceHash" = ${sourceHash} LIMIT 1`
      if (sent[0]) {
        if (cardId) await addCardSticker(cardId, String(sent[0].id))
        return NextResponse.json({ id: String(sent[0].id) })
      }
    } catch (error) {
      console.error("publish lookup failed", safeErrorMessage(error))
      return NextResponse.json({ error: "Não deu para publicar agora. Tenta de novo." }, { status: 502 })
    }
  }

  let videoUrl: string | null = null
  let whatsappUrl: string | null = null
  let sealedUrl: string | null = null
  let thumbnailUrl: string | null = null
  try {
    videoUrl = await putFile(`stickers/${id}.mp4`, Buffer.from(videoBytes), "video/mp4")
    whatsappUrl = separateWhatsapp
      ? await putFile(`stickers/${id}-wa.mp4`, Buffer.from(whatsappBytes), "video/mp4")
      : videoUrl
    sealedUrl = sealedBytes
      ? await putFile(`stickers/${id}-wa-selo.mp4`, Buffer.from(sealedBytes), "video/mp4")
      : null
    thumbnailUrl = await putFile(`stickers/${id}.jpg`, Buffer.from(thumbBytes), "image/jpeg")
    await sql`
      INSERT INTO stickers (id, title, "thumbnailUrl", "videoUrl", "whatsappUrl", "sealedUrl", duration, category, "isPrivate", "userId", "sourceHash", "publisherIp", "originLink")
      VALUES (${id}, ${title}, ${thumbnailUrl}, ${videoUrl}, ${whatsappUrl}, ${sealedUrl}, ${validated.duration}, ${category}, ${isPrivate}, ${user?.id ?? null}, ${sourceHash}, ${publisherAddress(request)}, ${originLink})
    `
    forgetOldPublisherAddresses(sql)
    if (cardId) await addCardSticker(cardId, id).catch((error) => console.error("card sticker failed", safeErrorMessage(error)))
    // Sem conta: quem publicou leva um segredo para assumir a figurinha quando criar a conta.
    let claim: string | undefined
    if (!user && (forCard || whatsappEntryEnabled())) {
      claim = newStickerClaim()
      try {
        await sql`UPDATE stickers SET "claimHash" = ${hashStickerClaim(claim)} WHERE id = ${id}`
      } catch (error) {
        console.error("sticker claim failed", safeErrorMessage(error))
        claim = undefined
      }
    }
    if (!isPrivate) {
      try {
        revalidatePath("/")
        revalidatePath("/feed")
        revalidatePath("/explorar")
        revalidateTag(RANKING_TAG, "max")
      } catch (error) {
        console.error("revalidate failed", safeErrorMessage(error))
      }
      await trackFeedServer(
        "feed_figurinha_publicada",
        { userId: user?.id ?? null, anonId: posthogVisitor(request) },
        {
          figurinha_id: id,
          autor_id: authorKey(user?.id),
          categoria: category,
          duracao_audio: Math.round(validated.duration * 10) / 10,
          origem: videoOrigin(originLink),
        },
      )
    }
    return NextResponse.json({
      id,
      title,
      category,
      isPrivate,
      thumbnailUrl,
      videoUrl,
      whatsappUrl,
      sealedUrl,
      duration: validated.duration,
      claim,
    })
  } catch (error) {
    console.error("publish failed", safeErrorMessage(error))
    const urls = [videoUrl, whatsappUrl !== videoUrl ? whatsappUrl : null, sealedUrl, thumbnailUrl].filter(
      (url): url is string => Boolean(url),
    )
    await Promise.all(urls.map((url) => deleteFile(url).catch(() => undefined)))
    return NextResponse.json(
      { error: "Não deu para publicar agora. Seu arquivo continua disponível para baixar." },
      { status: 502 },
    )
  }
}
