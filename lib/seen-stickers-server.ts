import { cookies } from "next/headers"
import { parseSeen, SEEN_COOKIE } from "@/lib/seen-stickers"

/** Começo do id das figurinhas que quem pediu a página já viu (cookie gravado por markSeen). */
export async function readSeenStickers() {
  return parseSeen((await cookies()).get(SEEN_COOKIE)?.value)
}
