import { after } from "next/server"
import { blockBots } from "@/lib/bot-check"
import { crossSite, json, requireUser } from "@/lib/pack-api"
import { isProfileImageKind, PROFILE_IMAGES, profileImageProblem, type ProfileImageKind } from "@/lib/profiles"
import { ProfileError, setProfileImage } from "@/lib/profiles-db"
import { safeErrorMessage } from "@/lib/sanitize"
import { limitRequest } from "@/lib/shared-rate-limit"
import { deleteFile, putFile, storageConfigured } from "@/lib/storage"

/**
 * Foto e capa do perfil. PUT (formulário: `tipo` = avatar ou banner, `arquivo` = JPEG já recortado pelo navegador,
 * lib/profile-image.ts): confere o arquivo de verdade (JPEG inteiro, no tamanho certo, até o teto) e grava no R2 com
 * um nome novo, para o cache de um ano não mostrar a antiga. DELETE ?tipo=: tira. A antiga é apagada do R2 depois.
 */
export async function PUT(request: Request) {
  const user = await requireUser(request, "Entre na sua conta para pôr foto no perfil.")
  if (user instanceof Response) return user
  const blocked =
    crossSite(request) ??
    (await limitRequest(request, "profile-image", 20, 60 * 60 * 1000, {
      userId: user.id,
      message: "Você já trocou as imagens muitas vezes. Espera um pouco.",
    })) ??
    (await blockBots())
  if (blocked) return blocked
  if (!storageConfigured()) return json({ error: "O envio de imagens ainda não está configurado." }, 503)
  if (Number(request.headers.get("content-length") || "0") > PROFILE_IMAGES.banner.maxBytes + 20_000) {
    return json({ error: "A imagem ficou pesada demais. Tenta outra." }, 413)
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return json({ error: "Não consegui ler a imagem." }, 400)
  }
  const kind = form.get("tipo")
  const file = form.get("arquivo")
  if (!isProfileImageKind(kind) || !(file instanceof File)) return json({ error: "Faltou a imagem." }, 400)
  const bytes = new Uint8Array(await file.arrayBuffer())
  const problem = profileImageProblem(kind, bytes)
  if (problem) return json({ error: problem }, 400)

  let url: string | null = null
  try {
    url = await putFile(`perfis/${user.id}/${kind}-${crypto.randomUUID()}.jpg`, Buffer.from(bytes), "image/jpeg")
    const old = await setProfileImage(user.id, kind, url)
    if (old) after(() => deleteFile(old).catch(() => undefined))
    return json({ url })
  } catch (error) {
    if (url) await deleteFile(url).catch(() => undefined)
    return failure(error)
  }
}

export async function DELETE(request: Request) {
  const user = await requireUser(request, "Entre na sua conta.")
  if (user instanceof Response) return user
  const blocked = crossSite(request)
  if (blocked) return blocked
  const kind = new URL(request.url).searchParams.get("tipo")
  if (!isProfileImageKind(kind)) return json({ error: "Diga qual imagem tirar." }, 400)
  try {
    const old = await setProfileImage(user.id, kind as ProfileImageKind, null)
    if (old) after(() => deleteFile(old).catch(() => undefined))
    return json({ url: null })
  } catch (error) {
    return failure(error)
  }
}

function failure(error: unknown) {
  if (error instanceof ProfileError) return json({ error: error.message }, error.status)
  console.error("profile image failed", safeErrorMessage(error))
  return json({ error: "Não deu para salvar a imagem agora. Tenta de novo." }, 502)
}
