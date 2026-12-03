import { after } from "next/server"
import { blockBots } from "@/lib/bot-check"
import { getSql } from "@/lib/db"
import { sendModerationAlert } from "@/lib/email"
import { crossSite, json, readJson } from "@/lib/pack-api"
import { parseRemovalRequest, REMOVAL_REASONS } from "@/lib/removal-request"
import { safeErrorMessage } from "@/lib/sanitize"
import { limitRequest } from "@/lib/shared-rate-limit"

/** POST: pedido de remoção de conteúdo (/remocao). Grava para revisão e avisa quem modera por e-mail. */
export async function POST(request: Request) {
  const blocked =
    crossSite(request) ??
    (await limitRequest(request, "removal", 5, 60 * 60 * 1000, {
      message: "Você mandou muitos pedidos seguidos. Espera um pouco.",
    })) ??
    (await blockBots())
  if (blocked) return blocked

  const parsed = parseRemovalRequest(await readJson(request))
  if ("error" in parsed) return json({ error: parsed.error }, 400)
  const sql = getSql()
  if (!sql) return json({ error: "Não deu para mandar agora. Tenta de novo mais tarde." }, 503)

  const { name, email, links, reason, details } = parsed.request
  const id = crypto.randomUUID()
  try {
    await sql`
      INSERT INTO removal_requests (id, name, email, links, reason, details)
      VALUES (${id}, ${name}, ${email}, ${links}, ${reason}, ${details})
    `
  } catch (error) {
    console.error("removal request failed", safeErrorMessage(error))
    return json({ error: "Não deu para mandar agora. Tenta de novo daqui a pouco." }, 502)
  }
  const label = REMOVAL_REASONS.find((option) => option.id === reason)?.label ?? reason
  after(() =>
    sendModerationAlert(`Pedido de remoção: ${label}`, [
      `Pedido: ${id}`,
      `Nome: ${name}`,
      `E-mail: ${email}`,
      `Motivo: ${label}`,
      "",
      "Figurinhas:",
      links,
      "",
      "Detalhes:",
      details,
      "",
      "Revise no Neon (README, Moderação) e responda pelo e-mail de quem pediu.",
    ]),
  )
  return json({ ok: true })
}
