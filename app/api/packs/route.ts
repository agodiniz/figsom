import { NextResponse } from "next/server"
import { packFailure, json, readJson, requireUser, writeLimited } from "@/lib/pack-api"
import { isUuid, sanitizePackName } from "@/lib/pack-rules"
import { createPack, packsWithSticker, listPacks } from "@/lib/packs"

/** GET: pacotes do usuário. Com ?figurinha=<id>, diz em quais deles a figurinha já está. */
export async function GET(request: Request) {
  const user = await requireUser(request)
  if (user instanceof NextResponse) return user
  const stickerId = new URL(request.url).searchParams.get("figurinha")
  try {
    const [packs, containing] = await Promise.all([
      listPacks(user.id),
      isUuid(stickerId) ? packsWithSticker(user.id, stickerId) : Promise.resolve([]),
    ])
    return json({ packs, containing })
  } catch (error) {
    return packFailure(error, "list packs")
  }
}

/** POST { name }: cria um pacote. */
export async function POST(request: Request) {
  const user = await requireUser(request)
  if (user instanceof NextResponse) return user
  const limited = await writeLimited(request, user)
  if (limited) return limited
  const name = sanitizePackName((await readJson(request)).name)
  if (!name) return json({ error: "Dá um nome para o pacote." }, 400)
  try {
    return json({ pack: await createPack(user.id, name) }, 201)
  } catch (error) {
    return packFailure(error, "create pack")
  }
}
