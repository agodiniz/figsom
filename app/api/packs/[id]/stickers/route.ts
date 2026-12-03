import { NextResponse } from "next/server"
import { packFailure, json, readJson, requireUser, writeLimited } from "@/lib/pack-api"
import { isUuid } from "@/lib/pack-rules"
import { addStickerToPack, removeStickerFromPack } from "@/lib/packs"

/** POST { stickerId }: põe a figurinha no pacote. DELETE { stickerId }: tira. */

async function target(request: Request, params: Promise<{ id: string }>) {
  const { id } = await params
  const { stickerId } = await readJson(request)
  if (!isUuid(id)) return json({ error: "Pacote não encontrado." }, 404)
  if (!isUuid(stickerId)) return json({ error: "Figurinha não encontrada." }, 404)
  return { packId: id, stickerId }
}

export async function POST(request: Request, { params }: RouteContext<"/api/packs/[id]/stickers">) {
  const user = await requireUser(request)
  if (user instanceof NextResponse) return user
  const limited = await writeLimited(request, user)
  if (limited) return limited
  const ids = await target(request, params)
  if (ids instanceof NextResponse) return ids
  try {
    await addStickerToPack(user.id, ids.packId, ids.stickerId)
    return json({ ok: true })
  } catch (error) {
    return packFailure(error, "add sticker to pack")
  }
}

export async function DELETE(request: Request, { params }: RouteContext<"/api/packs/[id]/stickers">) {
  const user = await requireUser(request)
  if (user instanceof NextResponse) return user
  const limited = await writeLimited(request, user)
  if (limited) return limited
  const ids = await target(request, params)
  if (ids instanceof NextResponse) return ids
  try {
    await removeStickerFromPack(user.id, ids.packId, ids.stickerId)
    return json({ ok: true })
  } catch (error) {
    return packFailure(error, "remove sticker from pack")
  }
}
