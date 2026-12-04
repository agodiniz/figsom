/**
 * Eventos do funil no PostHog, mandados pelo bot (os do site estão em lib/analytics.ts e lib/analytics-server.ts).
 * Quem tem conta com o WhatsApp confirmado vai com o id da conta, o mesmo do site. Quem não tem vai com um hash do
 * número: o número nunca sai em texto aberto. Sem POSTHOG_KEY, nada é mandado.
 */
import { createHash } from 'node:crypto';

export type BotEvent =
  | 'figurinha_enviada_bot'
  | 'aviso_sem_selo_enviado'
  | 'limite_gratis_mostrado'
  | 'whatsapp_confirmado'
  | 'extra_gratis_usado'
  | 'convite_convertido';

export type Properties = Record<string, string | number | boolean | null | undefined>;

/** Id anônimo e estável de um WhatsApp sem conta: não dá para voltar ao número. */
export function anonymousId(person: string): string {
  return `wa_${createHash('sha256').update(`figsom-analytics:${person}`).digest('hex').slice(0, 24)}`;
}

export type Analytics = { capture(event: BotEvent, who: { userId?: string; person: string }, properties?: Properties): void };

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
  return {
    capture(event, who, properties = {}) {
      if (!key) return;
      const distinctId = who.userId ?? anonymousId(who.person);
      const body = JSON.stringify({
        api_key: key,
        event,
        distinct_id: distinctId,
        timestamp: new Date().toISOString(),
        properties: {
          ...defaults,
          ...properties,
          tem_conta: !!who.userId,
          $lib: 'figsom-bot',
          // Sem conta, não cria perfil de pessoa no PostHog: é só um hash.
          ...(who.userId ? {} : { $process_person_profile: false }),
        },
      });
      // Nunca segura o atendimento: manda em segundo plano e só registra a falha.
      void fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal: AbortSignal.timeout(5_000),
      })
        .then((response) => {
          if (!response.ok) onError(`PostHog recusou ${event}: ${response.status}`);
        })
        .catch((error: unknown) => onError(`Não consegui mandar ${event}: ${error instanceof Error ? error.message : String(error)}`));
    },
  };
}
