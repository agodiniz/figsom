import { io } from "next/cache"
import { limitAppRead, readAppViewer } from "@/lib/app-api"
import { houseProfile } from "@/lib/explore-db"
import { json } from "@/lib/pack-api"
import { HOUSE_HANDLE, normalizeHandle } from "@/lib/profiles"
import { getPublicProfile } from "@/lib/profiles-db"
import { safeErrorMessage } from "@/lib/sanitize"
import { listCreatorStickers, listPopularCreatorStickers } from "@/lib/stickers"

/**
 * GET ?aba=populares&cursor=: o perfil público do app nativo, como /perfil/<apelido>. Os dados da pessoa (ou da casa)
 * vêm só na primeira página; as outras são só figurinhas.
 */
export async function GET(request: Request, { params }: RouteContext<"/api/app/perfis/[apelido]">) {
  await io()
  const limited = await limitAppRead(request)
  if (limited) return limited
  const handle = normalizeHandle((await params).apelido)
  const search = new URL(request.url).searchParams
  const cursor = search.get("cursor")
  const viewer = (await readAppViewer(request)).userId
  try {
    if (handle === HOUSE_HANDLE) {
      const [profile, page] = await Promise.all([
        cursor ? undefined : houseProfile(),
        listCreatorStickers({ house: true }, viewer, cursor),
      ])
      return answer(page, profile)
    }
    const found = handle ? await getPublicProfile(handle, viewer) : null
    if (!found) return json({ error: "Esse perfil não existe." }, 404)
    // O id da conta não sai do servidor.
    const { userId, ...profile } = found
    const page =
      search.get("aba") === "populares"
        ? await listPopularCreatorStickers(userId, viewer)
        : await listCreatorStickers({ ownerId: userId }, viewer, cursor)
    return answer(page, cursor ? undefined : profile)
  } catch (error) {
    console.error("app profile failed", safeErrorMessage(error))
    return json({ error: "Não deu para carregar o perfil agora." }, 502)
  }
}

function answer(page: Awaited<ReturnType<typeof listCreatorStickers>>, profile: object | undefined) {
  if (page.error || !page.databaseConfigured) return json({ error: page.error ?? "O perfil está fora do ar." }, 503)
  return json({ stickers: page.stickers, nextCursor: page.nextCursor, profile })
}
