import { createHash } from "node:crypto"
import { MODEL_VERSION, SIGNUP_PLACE_COOKIE } from "@/lib/analytics-shared"
import { appConfig } from "@/lib/app-config"

/**
 * Eventos do funil que só o servidor vê, mandados direto à API de captura do PostHog. O distinct_id é o id da
 * conta, o mesmo que o navegador usa em posthog.identify. Todo evento leva `cota_base` (envios por dia com conta) e `cota_sem_conta`, como os
 * do bot, para comparar períodos com cotas grátis diferentes.
 *
 * O envio é esperado (await) antes da função da Vercel responder. `after()` perdia o evento quando a função
 * congelava antes do flush.
 */
export type ServerEvent =
  | "pix_gerado"
  | "pix_pago"
  | "cartao_pago"
  | "pix_expirou"
  | "email_confirmado"
  | "cadastro_concluido"
  | "login_concluido"
  | "convite_aberto"
  | "convite_convertido"
  | "whatsapp_confirmado"
  | "whatsapp_codigo_enviado"
  | "whatsapp_sessao_transferida"
  | "plano_ativado"
  | "perfil_ativado"
  | "perfil_apelido_trocado"
  | "perfil_desativado"
  | "perfil_seguido"
  | "perfil_deixou_de_seguir"
  | FeedServerEvent

/** Eventos do feed que só valem depois de gravar no banco: saem daqui, para a contagem bater com ele. */
export type FeedServerEvent =
  | "feed_reacao_adicionada"
  | "feed_reacao_removida"
  | "feed_comentario_enviado"
  | "feed_comentario_reagido"
  | "feed_figurinha_denunciada"
  | "feed_conteudo_removido"
  | "feed_figurinha_publicada"
  | "feed_figurinha_privada"
  | "feed_figurinha_enviada_amigo"

const region = process.env.NEXT_PUBLIC_POSTHOG_REGION === "eu" ? "eu" : "us"

type Value = string | number | boolean | null
/** Valores do evento. `$set` e `$set_once` levam propriedades da pessoa (lib/person-props.ts). */
type Properties = Record<string, Value | Record<string, Value>>

/** O lugar do cadastro guardado nesse cookie, ou null. Só aceita texto curto e simples. */
export function signupPlace(cookieHeader: string | null | undefined): string | null {
  const raw = (cookieHeader ?? "")
    .split(/;\s*/)
    .find((part) => part.startsWith(`${SIGNUP_PLACE_COOKIE}=`))
    ?.slice(SIGNUP_PLACE_COOKIE.length + 1)
  return raw && /^[a-z0-9_]{1,30}$/.test(raw) ? raw : null
}

/** Manda agora e espera a resposta. Nunca lança: sem chave, sem rede ou com o PostHog fora, o evento só se perde. */
export async function captureServer(event: ServerEvent | "$identify", distinctId: string, properties: Properties = {}) {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY
  if (!key || !distinctId) return
  try {
    const { envios } = await appConfig()
    await fetch(`https://${region}.i.posthog.com/i/v0/e/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: key,
        event,
        distinct_id: distinctId,
        timestamp: new Date().toISOString(),
        properties: {
          cota_base: envios.comConta,
          cota_sem_conta: envios.semConta,
          modelo_versao: MODEL_VERSION,
          ...properties,
          $lib: "figsom-servidor",
        },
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

/** distinct_id dos eventos que não são de uma pessoa: remoção automática e decisões da moderação. */
export const FEED_SYSTEM_ID = "figsom-moderacao"

/**
 * Chave do criador da figurinha para o PostHog (`autor_id`): um hash do id da conta, que não volta para ela. Vai no
 * feed público e nos eventos, então o id da conta não aparece para ninguém. Figurinha sem dono: null.
 */
export function authorKey(userId: string | null | undefined): string | null {
  if (!userId) return null
  return `a_${createHash("sha256").update(`figsom-autor:${userId}`).digest("hex").slice(0, 16)}`
}

/**
 * Evento do feed do lado do servidor. Com conta, vai com o id da conta. Sem conta, com o id anônimo do PostHog que
 * o navegador mandou (`ph`) ou o do cookie; sem nenhum, com um id solto que não cria perfil de pessoa.
 * `system`: ação do próprio site ou da moderação (a remoção automática), no id FEED_SYSTEM_ID, sem perfil.
 */
export function trackFeedServer(
  event: FeedServerEvent,
  who: { userId?: string | null; anonId?: string | null; system?: boolean },
  properties: Properties,
): Promise<void> {
  if (who.system) return captureServer(event, FEED_SYSTEM_ID, { ...properties, $process_person_profile: false })
  if (who.userId) return captureServer(event, who.userId, { ...properties, logado: true })
  return captureServer(event, who.anonId || `anon_${crypto.randomUUID()}`, {
    ...properties,
    logado: false,
    ...(who.anonId ? {} : { $process_person_profile: false }),
  })
}
