import { after } from "next/server"
import { revalidatePath, revalidateTag } from "next/cache"
import { RANKING_TAG } from "@/lib/ranking"
import { stickerCacheTag } from "@/lib/stickers"
import { getCurrentUser, isAppSession } from "@/lib/auth"
import { hoursSince, trackFeedFromRequest } from "@/lib/analytics-feed-server"
import { getSql } from "@/lib/db"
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
    ((await isAppSession(request)) ? null : await blockBots())
  if (blocked) return blocked
  const { id } = await params
  if (!isUuid(id)) return json({ error: "Figurinha não encontrada." }, 404)
  const { reason, contexto } = await readJson(request)
  if (!isReportReason(reason)) return json({ error: "Escolha o motivo da denúncia." }, 400)

  const user = await getCurrentUser(request.headers)
  const reporter = user ? `user:${user.id}` : `ip:${clientKey(request, "report")}`
  try {
    const result = await reportSticker(id, reporter, reason, user?.id ?? null)
    if (!result) return json({ error: "Figurinha não encontrada." }, 404)
    const sql = getSql()
    if (sql) {
      const event = { request, stickerId: id, userId: user?.id ?? null, context: contexto }
      // Sem o texto da denúncia (o formulário só tem o motivo).
      await trackFeedFromRequest(sql, "feed_figurinha_denunciada", {
        ...event,
        properties: { motivo: reason, alvo: "figurinha", comentario_id: null },
      })
      if (result.hidden) {
        await trackFeedFromRequest(sql, "feed_conteudo_removido", {
          ...event,
          system: true,
          properties: {
            alvo: "figurinha",
            comentario_id: null,
            removido_por: "automatico",
            motivo: reason,
            horas_ate_remocao: hoursSince(result.firstReportAt),
          },
        })
      }
    }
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
        revalidatePath("/explorar")
        revalidateTag(RANKING_TAG, "max")
        // A página da figurinha sai do cache na hora (privada ou fora do ar não pode continuar aberta).
        revalidateTag(stickerCacheTag(id), { expire: 0 })
      } catch (error) {
        console.error("revalidate failed", safeErrorMessage(error))
      }
    }
    return json({ ok: true })
  } catch (error) {
    return packFailure(error, "report sticker")
  }
}
