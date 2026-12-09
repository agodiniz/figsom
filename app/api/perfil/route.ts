import { after } from "next/server"
import { captureServer } from "@/lib/analytics-server"
import { crossSite, json, readJson, requireUser } from "@/lib/pack-api"
import { HANDLE_PROBLEM_MESSAGES, handleProblem, normalizeHandle, parseProfileFields, profilePath } from "@/lib/profiles"
import { myProfile, ProfileError, removeProfile, saveProfile } from "@/lib/profiles-db"
import { safeErrorMessage } from "@/lib/sanitize"
import { limitRequest } from "@/lib/shared-rate-limit"
import { deleteFile } from "@/lib/storage"

/**
 * O perfil público da conta (sql/034 e sql/035). GET: o perfil para editar, ou null.
 * PUT { handle, displayName, bio, location, website }: ativa o perfil ou salva. DELETE: desativa (some do feed, quem
 * seguia deixa de seguir, e a foto e a capa são apagadas).
 */
export async function GET(request: Request) {
  const user = await requireUser(request, "Entre na sua conta para ver o seu perfil.")
  if (user instanceof Response) return user
  try {
    const profile = await myProfile(user.id)
    return json({ profile, path: profile ? profilePath(profile.handle) : null })
  } catch (error) {
    return failure(error, "profile read")
  }
}

export async function PUT(request: Request) {
  const user = await requireUser(request, "Entre na sua conta para editar o seu perfil.")
  if (user instanceof Response) return user
  const blocked =
    crossSite(request) ??
    (await limitRequest(request, "profile", 20, 10 * 60 * 1000, {
      userId: user.id,
      message: "Você já salvou o perfil muitas vezes. Espera um pouco.",
    }))
  if (blocked) return blocked
  const body = await readJson(request)
  const handle = normalizeHandle(body.handle)
  const problem = handleProblem(handle)
  if (problem || !handle) {
    return json({ error: HANDLE_PROBLEM_MESSAGES[problem ?? "length"], code: problem, field: "handle" }, 400)
  }
  const parsed = parseProfileFields(body)
  if ("problem" in parsed) return json({ error: parsed.problem.message, field: parsed.problem.field }, 400)
  try {
    const saved = await saveProfile(user.id, handle, parsed.fields)
    if (saved === "taken") return json({ error: HANDLE_PROBLEM_MESSAGES.taken, code: "taken", field: "handle" }, 409)
    if (saved.created) await captureServer("perfil_ativado", user.id)
    else if (saved.handleChanged) await captureServer("perfil_apelido_trocado", user.id)
    return json({ handle, path: profilePath(handle) })
  } catch (error) {
    return failure(error, "profile save")
  }
}

export async function DELETE(request: Request) {
  const user = await requireUser(request, "Entre na sua conta.")
  if (user instanceof Response) return user
  const blocked = crossSite(request)
  if (blocked) return blocked
  try {
    const images = await removeProfile(user.id)
    if (images) {
      await captureServer("perfil_desativado", user.id)
      after(() => Promise.all(images.map((url) => deleteFile(url).catch(() => undefined))))
    }
    return json({ handle: null, path: null })
  } catch (error) {
    return failure(error, "profile remove")
  }
}

function failure(error: unknown, action: string) {
  if (error instanceof ProfileError) return json({ error: error.message }, error.status)
  console.error(`${action} failed`, safeErrorMessage(error))
  return json({ error: "Não deu certo agora. Tenta de novo daqui a pouco." }, 502)
}
