import { cookies } from "next/headers"
import { getCurrentUser } from "@/lib/auth"
import { parseSeen, SEEN_COOKIE } from "@/lib/seen-stickers"

/**
 * Quem está pedindo o feed: o começo do id das figurinhas que esse aparelho já viu (cookie gravado por markSeen)
 * e, com conta, o id dela (as vistas guardadas em sticker_views e os gostos dela).
 */
export async function readFeedViewer(): Promise<{ seen: string[]; userId: string | null }> {
  const [jar, user] = await Promise.all([cookies(), getCurrentUser()])
  return { seen: parseSeen(jar.get(SEEN_COOKIE)?.value), userId: user?.id ?? null }
}
