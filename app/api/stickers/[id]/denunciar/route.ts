import { after } from "next/server"
import { revalidatePath } from "next/cache"
import { getCurrentUser } from "@/lib/auth"
import { blockBots } from "@/lib/bot-check"
import { sendModerationAlert } from "@/lib/email"
import { crossSite, json, packFailure, readJson } from "@/lib/pack-api"
import { isUuid } from "@/lib/pack-rules"
import { clientKey } from "@/lib/rate-limit"
import { isReportReason } from "@/lib/report-reasons"
import { isSevere, reportSticker } from "@/lib/reports"
import { limitRequest } from "@/lib/shared-rate-limit"
import { safeErrorMessage } from "@/lib/sanitize"

/** POST { reason }: denuncia a figurinha. Não pede conta; sem conta, a pessoa conta pelo IP. */
export async function POST(request: Request, { params }: RouteContext<"/api/stickers/[id]/denunciar">) {
  const blocked =
    crossSite(request) ??
    (await limitRequest(request, "report", 10, 60 * 60 * 1000, {
      message: "Você mandou muitas denúncias seguidas. Espera um pouco.",
    })) ??
    (await blockBots())
  if (blocked) return blocked
  const { id } = await params
  if (!isUuid(id)) return json({ error: "Figurinha não encontrada." }, 404)
  const { reason } = await readJson(request)
  if (!isReportReason(reason)) return json({ error: "Escolha o motivo da denúncia." }, 400)

  const user = await getCurrentUser(request.headers)
  const reporter = user ? `user:${user.id}` : `ip:${clientKey(request, "report")}`
  try {
    const result = await reportSticker(id, reporter, reason, user?.id ?? null)
    if (!result) return json({ error: "Figurinha não encontrada." }, 404)
    if (result.hidden || isSevere(reason)) {
      after(() =>
        sendModerationAlert(result.hidden ? "Figurinha saiu do ar" : "Denúncia grave", [
          `Figurinha: ${id}`,
          `Motivo: ${reason}`,
          `Quem denunciou: ${user ? "conta" : "visitante sem conta"}`,
          result.hidden ? "Ela já saiu do feed. Revise no Neon (README, Moderação)." : "Ela continua no ar até mais denúncias ou revisão.",
        ]),
      )
    }
    if (result.hidden) {
      console.warn("sticker hidden after report", id, reason)
      try {
        revalidatePath("/")
        revalidatePath("/feed")
      } catch (error) {
        console.error("revalidate failed", safeErrorMessage(error))
      }
    }
    return json({ ok: true })
  } catch (error) {
    return packFailure(error, "report sticker")
  }
}
