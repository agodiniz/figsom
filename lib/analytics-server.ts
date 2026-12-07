import { FREE_PER_DAY, GUEST_FREE_PER_DAY } from "@/lib/free-quota"

/**
 * Eventos do funil que só o servidor vê, mandados direto à API de captura do PostHog. O distinct_id é o id da
 * conta, o mesmo que o navegador usa em posthog.identify. Todo evento leva `cota_base` (FREE_PER_DAY) e `cota_sem_conta` (GUEST_FREE_PER_DAY), como os
 * do bot, para comparar períodos com cotas grátis diferentes.
 *
 * O envio é esperado (await) antes da função da Vercel responder. `after()` perdia o evento quando a função
 * congelava antes do flush.
 */
export type ServerEvent =
  | "pix_gerado"
  | "pix_pago"
  | "pix_expirou"
  | "email_confirmado"
  | "cadastro_concluido"
  | "login_concluido"
  | "convite_aberto"
  | "convite_convertido"
  | "whatsapp_confirmado"

const region = process.env.NEXT_PUBLIC_POSTHOG_REGION === "eu" ? "eu" : "us"

type Properties = Record<string, string | number | boolean | null>

/** Manda agora e espera a resposta. Nunca lança: sem chave, sem rede ou com o PostHog fora, o evento só se perde. */
export async function captureServer(event: ServerEvent | "$identify", distinctId: string, properties: Properties = {}) {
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
        properties: { cota_base: FREE_PER_DAY, cota_sem_conta: GUEST_FREE_PER_DAY, ...properties, $lib: "figsom-servidor" },
      }),
      signal: AbortSignal.timeout(2000),
    })
  } catch {
    // Analytics nunca pode quebrar um pagamento ou um cadastro.
  }
}

/** Manda e espera. Quem chama numa rota precisa dar await antes de devolver a resposta. */
export function trackServer(event: ServerEvent, distinctId: string, properties?: Properties): Promise<void> {
  return captureServer(event, distinctId, properties)
}

/**
 * Liga o anônimo do navegador (cookie do PostHog, quando a pessoa aceitou a medição) ao id da conta.
 * Sem cookie, ainda marca a pessoa como identificada: o Pix e o cadastro passam a cair nela, não num id solto.
 */
export async function identifyServer(userId: string, anonId?: string | null) {
  if (!userId) return
  const properties: Properties = {}
  if (anonId && anonId !== userId) properties.$anon_distinct_id = anonId
  await captureServer("$identify", userId, properties)
}

/** Id anônimo do PostHog neste cookie, quando o navegador já passou pelo site e aceitou a medição. */
export function posthogDistinctId(cookieHeader: string | null | undefined): string | null {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY
  if (!key || !cookieHeader) return null
  const name = `ph_${key}_posthog=`
  const raw = cookieHeader
    .split(/;\s*/)
    .find((part) => part.startsWith(name))
    ?.slice(name.length)
  if (!raw) return null
  try {
    const id = (JSON.parse(decodeURIComponent(raw)) as { distinct_id?: unknown }).distinct_id
    return typeof id === "string" && id.length > 0 && id.length <= 200 ? id : null
  } catch {
    return null
  }
}

/** Id anônimo do PostHog deste navegador, quando ele já passou pelo site: liga a abertura ao resto do funil. */
export function posthogVisitor(request: Request): string | null {
  return posthogDistinctId(request.headers.get("cookie"))
}
