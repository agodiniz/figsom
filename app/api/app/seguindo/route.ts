import { io } from "next/cache"
import { limitAppRead, readAppViewer } from "@/lib/app-api"
import { json } from "@/lib/pack-api"
import { listCreatorStickers } from "@/lib/stickers"

/** GET ?cursor=: a aba "Seguindo" do app nativo, das mais novas. Pede conta. */
export async function GET(request: Request) {
  await io()
  const limited = await limitAppRead(request)
  if (limited) return limited
  const { userId } = await readAppViewer(request)
  if (!userId) return json({ error: "Entre na sua conta para ver quem você segue." }, 401)
  const page = await listCreatorStickers({ followerId: userId }, userId, new URL(request.url).searchParams.get("cursor"))
  if (page.error || !page.databaseConfigured) return json({ error: page.error ?? "O feed está fora do ar." }, 503)
  return json({ stickers: page.stickers, nextCursor: page.nextCursor })
}
