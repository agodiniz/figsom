import { NextResponse } from "next/server"
import { io } from "next/cache"
import { unstable_rethrow } from "next/navigation"
import { getSql } from "@/lib/db"
import { limitRequest } from "@/lib/shared-rate-limit"
import { safeErrorMessage } from "@/lib/sanitize"
import { isPublicMediaUrl } from "@/lib/media-url"
import { isJpeg, isMp4 } from "@/lib/mp4"
import { parseRange } from "@/lib/http-range"
import { fetchFile } from "@/lib/storage"

const MAX_MEDIA_BYTES = 8 * 1024 * 1024

export async function GET(request: Request) {
  await io()
  // Cada pedido baixa até 8 MB do Blob e repassa: o limite vale para todas as instâncias (lib/shared-rate-limit.ts).
  // A galeria usa o Blob direto; isto aqui é a reserva e o "baixar", então o teto pode ser baixo.
  const limited =
    (await limitRequest(request, "media", 120, 60 * 1000, { message: "Muitos pedidos." })) ??
    (await limitRequest(request, "media-hour", 1500, 60 * 60 * 1000, { message: "Muitos pedidos." }))
  if (limited) return limited

  const raw = new URL(request.url).searchParams.get("url")
  const download = new URL(request.url).searchParams.get("download") === "1"
  if (!raw) return new NextResponse("Pedido inválido.", { status: 400 })
  const target = isPublicMediaUrl(raw)
  if (!target) return new NextResponse("Endereço não permitido.", { status: 403 })

  const sql = getSql()
  if (!sql) return new NextResponse("Mídia indisponível.", { status: 404 })

  try {
    const rows = await sql`
      SELECT id, "videoUrl", "thumbnailUrl", "whatsappUrl", "sealedUrl", "isPrivate"
      FROM stickers
      WHERE "hiddenAt" IS NULL
        AND ("videoUrl" = ${target.toString()}
         OR "thumbnailUrl" = ${target.toString()}
         OR "whatsappUrl" = ${target.toString()}
         OR "sealedUrl" = ${target.toString()})
      LIMIT 1
    `
    const row = rows[0] as
      | {
          id: string
          videoUrl: string
          thumbnailUrl: string
          whatsappUrl: string | null
          sealedUrl: string | null
          isPrivate: boolean
        }
      | undefined
    if (!row) return new NextResponse("Mídia não encontrada.", { status: 404 })

    const upstream = await fetchFile(target.toString())
    if (!upstream.ok || !upstream.body) {
      return new NextResponse("Não consegui abrir a mídia.", { status: 502 })
    }
    const declared = Number(upstream.headers.get("content-length") || "0")
    if (declared > MAX_MEDIA_BYTES) {
      return new NextResponse("Arquivo grande demais.", { status: 413 })
    }

    const bytes = await readCapped(upstream.body, MAX_MEDIA_BYTES)
    if (!bytes) return new NextResponse("Arquivo grande demais.", { status: 413 })
    const address = target.toString()
    const isWhatsapp = row.whatsappUrl === address
    const isSealed = row.sealedUrl === address
    const isFull = row.videoUrl === address
    const isVideo = isWhatsapp || isSealed || isFull
    if (isVideo && !isMp4(bytes)) return new NextResponse("Vídeo inválido.", { status: 415 })
    if (!isVideo && !isJpeg(bytes)) return new NextResponse("Imagem inválida.", { status: 415 })

    const filename = !isVideo
      ? `figurinha-com-audio-${row.id}.jpg`
      : isSealed || (isWhatsapp && row.whatsappUrl !== row.videoUrl)
        ? `figurinha-com-audio-${row.id}-whatsapp.mp4`
        : `figurinha-com-audio-${row.id}.mp4`
    const headers: Record<string, string> = {
      "Content-Type": isVideo ? "video/mp4" : "image/jpeg",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
      "Cache-Control": `${row.isPrivate ? "private" : "public"}, max-age=86400`,
      "Accept-Ranges": "bytes",
      "X-Content-Type-Options": "nosniff",
    }

    // O Safari do iPhone só toca vídeo se o servidor responder pedaços (206). Sem isso o <video>
    // dá erro assim que começa a carregar.
    const range = request.headers.get("range")
    if (range) {
      const slice = parseRange(range, bytes.byteLength)
      if (!slice) {
        return new NextResponse(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${bytes.byteLength}`, "Accept-Ranges": "bytes" },
        })
      }
      const [start, end] = slice
      return new NextResponse(Buffer.from(bytes.subarray(start, end + 1)), {
        status: 206,
        headers: {
          ...headers,
          "Cache-Control": "private, max-age=86400",
          "Content-Range": `bytes ${start}-${end}/${bytes.byteLength}`,
          "Content-Length": String(end - start + 1),
        },
      })
    }

    return new NextResponse(Buffer.from(bytes), {
      headers: { ...headers, "Content-Length": String(bytes.byteLength) },
    })
  } catch (error) {
    unstable_rethrow(error)
    console.error("media proxy failed", safeErrorMessage(error))
    return new NextResponse("Não consegui abrir a mídia.", { status: 502 })
  }
}

async function readCapped(body: ReadableStream<Uint8Array>, max: number) {
  const reader = body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (!value) continue
    total += value.byteLength
    if (total > max) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}
