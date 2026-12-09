import { json, requireUser } from "@/lib/pack-api"
import { safeErrorMessage } from "@/lib/sanitize"
import { listFriends, ShareError } from "@/lib/shares-db"

/** GET ?q=: os amigos da conta (quem se segue mutuamente), para escolher para quem enviar uma figurinha. */
export async function GET(request: Request) {
  const user = await requireUser(request, "Entre na sua conta para enviar figurinhas para amigos.")
  if (user instanceof Response) return user
  const q = new URL(request.url).searchParams.get("q")
  try {
    return json({ friends: await listFriends(user.id, q) })
  } catch (error) {
    if (error instanceof ShareError) return json({ error: error.message }, error.status)
    console.error("friends failed", safeErrorMessage(error))
    return json({ error: "Não deu para carregar seus amigos." }, 502)
  }
}
