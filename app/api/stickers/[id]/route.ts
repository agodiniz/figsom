import { NextResponse } from "next/server"
import { revalidatePath, revalidateTag } from "next/cache"
import { RANKING_TAG } from "@/lib/ranking"
import { stickerCacheTag } from "@/lib/stickers"
import { authorKey, trackFeedServer } from "@/lib/analytics-server"
import { setStickerPrivate } from "@/lib/my-stickers"
import { json, packFailure, readJson, requireUser, writeLimited } from "@/lib/pack-api"
import { isUuid } from "@/lib/pack-rules"
import { VISIBILITIES } from "@/lib/visibility"

/** PATCH { visibility: "publica" | "privada" }: só quem criou a figurinha muda. */
export async function PATCH(request: Request, { params }: RouteContext<"/api/stickers/[id]">) {
  const user = await requireUser(request, "Entre na sua conta para mudar a figurinha.")
  if (user instanceof NextResponse) return user
  const limited = await writeLimited(request, user)
  if (limited) return limited
  const { id } = await params
  if (!isUuid(id)) return json({ error: "Figurinha não encontrada." }, 404)
  const { visibility } = await readJson(request)
  if (!VISIBILITIES.some((option) => option === visibility)) {
    return json({ error: "Escolha se a figurinha é pública ou privada." }, 400)
  }
  try {
    const isPrivate = visibility === "privada"
    const changed = await setStickerPrivate(user.id, id, isPrivate)
    if (!changed) return json({ error: "Figurinha não encontrada." }, 404)
    revalidatePath("/")
    revalidatePath("/feed")
    revalidatePath("/explorar")
    revalidateTag(RANKING_TAG, "max")
    // A página da figurinha sai do cache na hora (privada ou fora do ar não pode continuar aberta).
    revalidateTag(stickerCacheTag(id), { expire: 0 })
    // Só quando mudou de verdade: tocar de novo em "pública" não publica outra vez.
    if (changed.wasPrivate !== isPrivate) {
      await trackFeedServer(isPrivate ? "feed_figurinha_privada" : "feed_figurinha_publicada", { userId: user.id }, {
        figurinha_id: id,
        autor_id: authorKey(user.id),
        categoria: changed.category,
        ...(isPrivate ? {} : { duracao_audio: changed.duration, origem: "tornada_publica" }),
      })
    }
    return json({ id, visibility })
  } catch (error) {
    return packFailure(error, "change sticker visibility")
  }
}
