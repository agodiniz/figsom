import { NextResponse } from "next/server"
import { packFailure, json, readJson, requireUser, writeLimited } from "@/lib/pack-api"
import { isUuid, sanitizePackName } from "@/lib/pack-rules"
import { deletePack, getPack, renamePack } from "@/lib/packs"

const NOT_FOUND = { error: "Pacote não encontrado." }

export async function GET(request: Request, { params }: RouteContext<"/api/packs/[id]">) {
  const user = await requireUser(request)
  if (user instanceof NextResponse) return user
  const { id } = await params
  if (!isUuid(id)) return json(NOT_FOUND, 404)
  try {
    const pack = await getPack(user.id, id)
    return pack ? json({ pack }) : json(NOT_FOUND, 404)
  } catch (error) {
    return packFailure(error, "get pack")
  }
}

/** PATCH { name }: renomeia. */
export async function PATCH(request: Request, { params }: RouteContext<"/api/packs/[id]">) {
  const user = await requireUser(request)
  if (user instanceof NextResponse) return user
  const limited = await writeLimited(request, user)
  if (limited) return limited
  const { id } = await params
  if (!isUuid(id)) return json(NOT_FOUND, 404)
  const name = sanitizePackName((await readJson(request)).name)
  if (!name) return json({ error: "Dá um nome para o pacote." }, 400)
  try {
    return (await renamePack(user.id, id, name)) ? json({ id, name }) : json(NOT_FOUND, 404)
  } catch (error) {
    return packFailure(error, "rename pack")
  }
}

/** DELETE: apaga o pacote. As figurinhas continuam na galeria. */
export async function DELETE(request: Request, { params }: RouteContext<"/api/packs/[id]">) {
  const user = await requireUser(request)
  if (user instanceof NextResponse) return user
  const limited = await writeLimited(request, user)
  if (limited) return limited
  const { id } = await params
  if (!isUuid(id)) return json(NOT_FOUND, 404)
  try {
    return (await deletePack(user.id, id)) ? json({ id }) : json(NOT_FOUND, 404)
  } catch (error) {
    return packFailure(error, "delete pack")
  }
}
