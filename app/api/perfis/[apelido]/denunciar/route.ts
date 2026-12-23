import { after } from "next/server"
import { getCurrentUser, isAppSession } from "@/lib/auth"
import { blockBots } from "@/lib/bot-check"
import { sendModerationAlert } from "@/lib/email"
import { crossSite, json, readJson } from "@/lib/pack-api"
import { normalizeHandle } from "@/lib/profiles"
import { ProfileError, reportProfile } from "@/lib/profiles-db"
import { clientKey } from "@/lib/rate-limit"
import { isReportReason } from "@/lib/report-reasons"
import { isSevere } from "@/lib/reports"
import { safeErrorMessage } from "@/lib/sanitize"
import { limitRequest } from "@/lib/shared-rate-limit"

/**
 * POST { reason }: denuncia o perfil (foto, capa, nome ou bio). Não pede conta, mas só denúncia de conta tira a foto e
 * a capa do ar (lib/profiles-db.ts, reportProfile). Grave ou tirada do ar avisa a moderação.
 */
export async function POST(request: Request, { params }: RouteContext<"/api/perfis/[apelido]/denunciar">) {
  const blocked =
    crossSite(request) ??
    (await limitRequest(request, "report", 10, 60 * 60 * 1000, {
      message: "Você mandou muitas denúncias seguidas. Espera um pouco.",
    })) ??
    ((await isAppSession(request)) ? null : await blockBots())
  if (blocked) return blocked
  const handle = normalizeHandle(decodeURIComponent((await params).apelido))
  if (!handle) return json({ error: "Esse perfil não existe." }, 404)
  const { reason } = await readJson(request)
  if (!isReportReason(reason)) return json({ error: "Escolha o motivo da denúncia." }, 400)

  const user = await getCurrentUser(request.headers)
  const reporter = user ? `user:${user.id}` : `ip:${clientKey(request, "report")}`
  try {
    const result = await reportProfile(handle, reporter, reason, user?.id ?? null)
    if (!result) return json({ error: "Esse perfil não existe." }, 404)
    if (result.hidden || isSevere(reason)) {
      after(() =>
        sendModerationAlert(result.hidden ? "Foto e capa de perfil saíram do ar" : "Denúncia grave de perfil", [
          `Perfil: @${handle} (conta ${result.userId})`,
          `Motivo: ${reason}`,
          `Quem denunciou: ${user ? "conta" : "visitante sem conta"}`,
          result.hidden
            ? "A foto e a capa já saíram do ar. Revise no Neon: profiles.\"imagesHiddenAt\" = NULL devolve (README, Perfil e seguir)."
            : "Continua no ar até mais denúncias de contas ou revisão.",
        ]),
      )
    }
    return json({ ok: true })
  } catch (error) {
    if (error instanceof ProfileError) return json({ error: error.message }, error.status)
    console.error("report profile failed", safeErrorMessage(error))
    return json({ error: "Não deu para mandar agora. Tenta de novo." }, 502)
  }
}
