import { io } from "next/cache"
import { limitAppRead, readAppViewer } from "@/lib/app-api"
import { json } from "@/lib/pack-api"
import { listStickers } from "@/lib/stickers"

/** GET ?cursor=: o "Para você" do app nativo, na mesma ordem do /feed. */
export async function GET(request: Request) {
  await io()
  const limited = await limitAppRead(request)
  if (limited) return limited
  const page = await listStickers({
    search: null,
    category: null,
    cursor: new URL(request.url).searchParams.get("cursor"),
    ...(await readAppViewer(request)),
  })
  if (page.error || !page.databaseConfigured) return json({ error: page.error ?? "O feed está fora do ar." }, 503)
  return json({ stickers: page.stickers, nextCursor: page.nextCursor })
}
