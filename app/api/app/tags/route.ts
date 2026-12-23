import { io } from "next/cache"
import { limitAppRead } from "@/lib/app-api"
import { searchTags } from "@/lib/explore-db"
import { json } from "@/lib/pack-api"

/** GET ?q=: a aba "Tags" da busca do Explorar, para o app nativo. */
export async function GET(request: Request) {
  await io()
  const limited = await limitAppRead(request)
  if (limited) return limited
  return json({ tags: await searchTags((new URL(request.url).searchParams.get("q") ?? "").slice(0, 300)) })
}
