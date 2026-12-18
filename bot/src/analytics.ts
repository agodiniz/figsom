/**
 * Eventos do funil no PostHog, mandados pelo bot (os do site estão em lib/analytics.ts e lib/analytics-server.ts).
 * Quem tem conta com o WhatsApp confirmado vai com o id da conta, o mesmo do site, e um $identify liga o hash
 * anônimo a essa conta. Quem não tem vai com o id anônimo do navegador de onde pediu (linkSite), quando o pedido trouxe
 * o código do site, ou com um hash do número: o número nunca sai em texto aberto.
 * Sem POSTHOG_KEY, nada é mandado. capture devolve a Promise: quem chama espera depois de já ter respondido no WhatsApp.
 */
import { createHash } from 'node:crypto';

export type BotEvent =
  | 'figurinha_enviada_bot'
  | 'aviso_sem_selo_enviado'
  | 'limite_gratis_mostrado'
  | 'whatsapp_confirmado'
  | 'convite_convertido'
  | 'limite_envio_atingido'
  | 'limite_link_atingido'
  | 'oferta_creditos_mostrada'
  | 'whatsapp_codigo_erro'
  | 'convite_conta_mostrado'
  | 'creditos_esgotados'
  | 'pacote_enviado'
  | 'plano_vencido';

type Value = string | number | boolean | null | undefined;
/** Valores do evento. `$set` e `$set_once` levam propriedades de pessoa (só com conta). */
export type Properties = Record<string, Value | Record<string, Value>>;

/** Id anônimo e estável de um WhatsApp sem conta: não dá para voltar ao número. */
export function anonymousId(person: string): string {
  return `wa_${createHash('sha256').update(`figsom-analytics:${person}`).digest('hex').slice(0, 24)}`;
}

export type Analytics = {
  capture(event: BotEvent, who: { userId?: string; person: string }, properties?: Properties): Promise<void>;
  /**
   * Liga a pessoa (sem conta) ao id anônimo do PostHog do navegador de onde veio o pedido (código "#abc12345" da
   * mensagem). Daí em diante, os eventos dela sem conta vão com esse id, e o funil do site continua no bot.
   */
  linkSite(person: string, distinctId: string): void;
};

/** Pessoas lembradas com o id do site. Passando disso, as mais antigas saem: é só analytics. */
const MAX_LINKED = 20_000;

/**
 * `defaults` vai em todo evento: hoje, a cota grátis do dia (`cota_base`), para comparar períodos com FREE_PER_DAY
 * diferente (item 7 do plano: testar 1 grátis por dia).
 */
export function createAnalytics(
  key: string | undefined,
  host = 'https://us.i.posthog.com',
  onError: (message: string) => void = () => undefined,
  defaults: Properties = {},
): Analytics {
  const endpoint = `${host.replace(/\/+$/, '')}/i/v0/e/`;
  const identified = new Set<string>();
  const siteIds = new Map<string, string>();

  async function post(event: string, distinctId: string, properties: Properties): Promise<boolean> {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: key,
          event,
          distinct_id: distinctId,
          timestamp: new Date().toISOString(),
          properties,
        }),
        signal: AbortSignal.timeout(5_000),
      });
      if (!response.ok) {
        onError(`PostHog recusou ${event}: ${response.status}`);
        return false;
      }
      return true;
    } catch (error: unknown) {
      onError(`Não consegui mandar ${event}: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  }

  return {
    async capture(event, who, properties = {}) {
      if (!key) return;
      const distinctId = who.userId ?? siteIds.get(who.person) ?? anonymousId(who.person);
      if (who.userId && !identified.has(who.userId)) {
        const linked = await post('$identify', who.userId, {
          $anon_distinct_id: anonymousId(who.person),
          $lib: 'figsom-bot',
        });
        if (linked) identified.add(who.userId);
      }
      await post(event, distinctId, {
        ...defaults,
        ...properties,
        tem_conta: !!who.userId,
        $lib: 'figsom-bot',
        // Sem conta, não cria perfil de pessoa no PostHog: é só um hash.
        ...(who.userId ? {} : { $process_person_profile: false }),
      });
    },
    linkSite(person, distinctId) {
      siteIds.delete(person);
      siteIds.set(person, distinctId);
      if (siteIds.size > MAX_LINKED) siteIds.delete(siteIds.keys().next().value!);
    },
  };
}
