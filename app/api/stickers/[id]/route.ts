import { NextResponse } from "next/server"
import { revalidatePath } from "next/cache"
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
    const changed = await setStickerPrivate(user.id, id, visibility === "privada")
    if (!changed) return json({ error: "Figurinha não encontrada." }, 404)
    revalidatePath("/")
    revalidatePath("/feed")
    return json({ id, visibility })
  } catch (error) {
    return packFailure(error, "change sticker visibility")
  }
}
