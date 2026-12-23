import { io } from "next/cache"
import { limitAppRead, readAppViewer } from "@/lib/app-api"
import { json } from "@/lib/pack-api"
import { getPublicSticker } from "@/lib/stickers"

/** Ids de figurinha: UUID hoje; aceita o formato antigo, como /feed/[id]. */
const STICKER_ID = /^[A-Za-z0-9-]{8,64}$/

/** GET: uma figurinha pública, para o link compartilhado que abre no app. */
export async function GET(request: Request, { params }: RouteContext<"/api/app/figurinhas/[id]">) {
  await io()
  const limited = await limitAppRead(request)
  if (limited) return limited
  const { id } = await params
  const sticker = STICKER_ID.test(id) ? await getPublicSticker(id, (await readAppViewer(request)).userId) : null
  if (!sticker) return json({ error: "Figurinha não encontrada." }, 404)
  return json({ sticker })
}
