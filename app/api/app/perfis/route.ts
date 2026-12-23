import { io } from "next/cache"
import { limitAppRead, readAppViewer } from "@/lib/app-api"
import { searchProfiles } from "@/lib/explore-db"
import { json } from "@/lib/pack-api"

/** GET ?q=: a aba "Perfis" da busca do Explorar, para o app nativo. */
export async function GET(request: Request) {
  await io()
  const limited = await limitAppRead(request)
  if (limited) return limited
  const query = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 300)
  return json({ people: await searchProfiles(query, (await readAppViewer(request)).userId) })
}
