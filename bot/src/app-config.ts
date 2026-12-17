/**
 * Limites e preços do banco (app_config, sql/040_plano_ilimitado.sql), com cache de 60 s: mudam sem deploy.
 * Valor ausente ou inválido usa o padrão. Precisa ser igual a lib/app-config.ts do site (tests/plan.test.ts confere).
 */
import { neon } from '@neondatabase/serverless';

export type PlanOption = 'mensal' | 'trimestral' | 'anual';
export type Plan = { valor: number; dias: number };

export type AppConfig = {
  envios: { semConta: number; comConta: number; plano: number };
  links: { semConta: number; comConta: number; plano: number; ipSemConta: number };
  pacotesGratis: boolean;
  convite: { creditos: number; teto: number };
  planos: Record<PlanOption, Plan>;
};

export const DEFAULT_CONFIG: AppConfig = {
  envios: { semConta: 0, comConta: 1, plano: 50 },
  links: { semConta: 1, comConta: 5, plano: 50, ipSemConta: 10 },
  pacotesGratis: false,
  convite: { creditos: 15, teto: 10 },
  planos: {
    mensal: { valor: 990, dias: 30 },
    trimestral: { valor: 1990, dias: 90 },
    anual: { valor: 4990, dias: 365 },
  },
};

export function parseConfig(rows: { key: string; value: unknown }[]): AppConfig {
  const values = new Map(rows.map((row) => [row.key, row.value]));
  const int = (key: string, fallback: number) => {
    const value = values.get(key);
    return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100_000 ? value : fallback;
  };
  const plans = values.get('planos') as Partial<Record<PlanOption, Partial<Plan>>> | undefined;
  const plan = (option: PlanOption): Plan => {
    const fallback = DEFAULT_CONFIG.planos[option];
    const { valor, dias } = plans?.[option] ?? {};
    // Preço abaixo de R$ 1 ou período absurdo é erro de digitação: fica o padrão.
    return {
      valor: Number.isInteger(valor) && valor! >= 100 && valor! <= 100_000 ? valor! : fallback.valor,
      dias: Number.isInteger(dias) && dias! >= 1 && dias! <= 400 ? dias! : fallback.dias,
    };
  };
  const d = DEFAULT_CONFIG;
  return {
    envios: {
      semConta: int('envios_dia_sem_conta', d.envios.semConta),
      comConta: int('envios_dia_com_conta', d.envios.comConta),
      plano: int('envios_dia_plano', d.envios.plano),
    },
    links: {
      semConta: int('links_dia_sem_conta', d.links.semConta),
      comConta: int('links_dia_com_conta', d.links.comConta),
      plano: int('links_dia_plano', d.links.plano),
      ipSemConta: int('links_dia_ip_sem_conta', d.links.ipSemConta),
    },
    pacotesGratis: values.get('pacotes_gratis') === true,
    convite: { creditos: int('convite_creditos', d.convite.creditos), teto: int('convite_teto', d.convite.teto) },
    planos: { mensal: plan('mensal'), trimestral: plan('trimestral'), anual: plan('anual') },
  };
}

export const CONFIG_TTL_MS = 60_000;

/** Lê a configuração, no máximo uma vez a cada 60 s. Sem banco, vale a última lida (ou o padrão). */
export function createConfigReader(databaseUrl: string, onError: (message: string) => void = () => undefined) {
  const sql = neon(databaseUrl);
  let current = DEFAULT_CONFIG;
  let readAt = 0;
  let pending: Promise<AppConfig> | undefined;
  return function readConfig(): Promise<AppConfig> {
    if (Date.now() - readAt < CONFIG_TTL_MS) return Promise.resolve(current);
    pending ??= (async () => {
      try {
        current = parseConfig((await sql`SELECT key, value FROM app_config`) as { key: string; value: unknown }[]);
        readAt = Date.now();
      } catch (error) {
        onError(`Não consegui ler a configuração: ${error instanceof Error ? error.message : String(error)}`);
      } finally {
        pending = undefined;
      }
      return current;
    })();
    return pending;
  };
}
