import { captureServer } from "@/lib/analytics-server"
import { crossSite, json, readJson, requireUser } from "@/lib/pack-api"
import { HANDLE_PROBLEM_MESSAGES, handleProblem, normalizeHandle, profilePath } from "@/lib/profiles"
import { myHandle, ProfileError, removeProfile, saveHandle } from "@/lib/profiles-db"
import { safeErrorMessage } from "@/lib/sanitize"
import { limitRequest } from "@/lib/shared-rate-limit"

/**
 * O perfil público da conta (sql/034_profiles_follows.sql). GET: o @apelido, ou null sem perfil.
 * PUT { handle }: ativa o perfil ou troca o @apelido. DELETE: desativa (some do feed, e quem seguia deixa de seguir).
 */
export async function GET(request: Request) {
  const user = await requireUser(request, "Entre na sua conta para ver o seu perfil.")
  if (user instanceof Response) return user
  try {
    const handle = await myHandle(user.id)
    return json({ handle, path: handle ? profilePath(handle) : null })
  } catch (error) {
    return failure(error, "profile read")
  }
}

export async function PUT(request: Request) {
  const user = await requireUser(request, "Entre na sua conta para ativar o seu perfil.")
  if (user instanceof Response) return user
  const blocked =
    crossSite(request) ??
    (await limitRequest(request, "profile", 10, 10 * 60 * 1000, {
      userId: user.id,
      message: "Você já trocou o @apelido muitas vezes. Espera um pouco.",
    }))
  if (blocked) return blocked
  const handle = normalizeHandle((await readJson(request)).handle)
  const problem = handleProblem(handle)
  if (problem || !handle) return json({ error: HANDLE_PROBLEM_MESSAGES[problem ?? "length"], code: problem }, 400)
  try {
    const before = await myHandle(user.id)
    if (before === handle) return json({ handle, path: profilePath(handle) })
    const saved = await saveHandle(user.id, handle)
    if (saved === "taken") return json({ error: HANDLE_PROBLEM_MESSAGES.taken, code: "taken" }, 409)
    await captureServer(saved.created ? "perfil_ativado" : "perfil_apelido_trocado", user.id)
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
    if (await removeProfile(user.id)) await captureServer("perfil_desativado", user.id)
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
