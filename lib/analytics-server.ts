import { after } from "next/server"
import { FREE_PER_DAY } from "@/lib/free-quota"

/**
 * Eventos do funil que só o servidor vê (Pix gerado, pago, expirado; e-mail confirmado), mandados direto à API de
 * captura do PostHog. O distinct_id é o id da conta, o mesmo que o navegador usa em posthog.identify. Todo evento leva
 * `cota_base` (FREE_PER_DAY), como os do bot, para comparar períodos com cotas grátis diferentes.
 */
export type ServerEvent = "pix_gerado" | "pix_pago" | "pix_expirou" | "email_confirmado" | "convite_aberto" | "convite_convertido" | "whatsapp_confirmado"

const region = process.env.NEXT_PUBLIC_POSTHOG_REGION === "eu" ? "eu" : "us"

/** Manda agora. Nunca lança: sem chave, sem rede ou com o PostHog fora, o evento só se perde. */
export async function captureServer(
  event: ServerEvent,
  distinctId: string,
  properties: Record<string, string | number | boolean | null> = {},
) {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY
  if (!key || !distinctId) return
  try {
    await fetch(`https://${region}.i.posthog.com/i/v0/e/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: key,
        event,
        distinct_id: distinctId,
        timestamp: new Date().toISOString(),
        properties: { cota_base: FREE_PER_DAY, ...properties, $lib: "figsom-servidor" },
      }),
      signal: AbortSignal.timeout(3000),
    })
  } catch {
    // Analytics nunca pode quebrar um pagamento.
  }
}

/** Manda depois da resposta, quando há um pedido em curso; fora dele (scripts, testes), manda na hora. */
export function trackServer(
  event: ServerEvent,
  distinctId: string,
  properties?: Record<string, string | number | boolean | null>,
) {
  try {
    after(() => captureServer(event, distinctId, properties))
  } catch {
    void captureServer(event, distinctId, properties)
  }
}

/** Id anônimo do PostHog deste navegador, quando ele já passou pelo site: liga a abertura ao resto do funil. */
export function posthogVisitor(request: Request): string | null {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY
  if (!key) return null
  const name = `ph_${key}_posthog=`
  const raw = (request.headers.get("cookie") ?? "")
    .split(/;\s*/)
    .find((part) => part.startsWith(name))
    ?.slice(name.length)
  if (!raw) return null
  try {
    const id = (JSON.parse(decodeURIComponent(raw)) as { distinct_id?: unknown }).distinct_id
    return typeof id === "string" && id.length <= 200 ? id : null
  } catch {
    return null
  }
}
