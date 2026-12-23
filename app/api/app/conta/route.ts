import { io } from "next/cache"
import { limitAppRead } from "@/lib/app-api"
import { getCurrentUser } from "@/lib/auth"
import { json } from "@/lib/pack-api"
import { myProfile } from "@/lib/profiles-db"
import { safeErrorMessage } from "@/lib/sanitize"
import { DEFAULT_NAME, isPlaceholderEmail } from "@/lib/whatsapp-entry"

/** GET: quem está no app: nome, e-mail (o de verdade) e, se tiver perfil, @apelido e foto. */
export async function GET(request: Request) {
  await io()
  const limited = await limitAppRead(request)
  if (limited) return limited
  const user = await getCurrentUser(request.headers)
  if (!user) return json({ error: "Entre na sua conta." }, 401)
  try {
    const profile = await myProfile(user.id)
    return json({
      account: {
        name: profile?.displayName || (user.name === DEFAULT_NAME ? null : user.name),
        email: isPlaceholderEmail(user.email) ? null : user.email,
        handle: profile?.handle ?? null,
        avatarUrl: profile && !profile.imagesHidden ? profile.avatarUrl : null,
      },
    })
  } catch (error) {
    console.error("app account failed", safeErrorMessage(error))
    return json({ error: "Não deu para carregar sua conta agora." }, 502)
  }
}
