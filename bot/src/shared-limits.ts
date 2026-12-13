/**
 * Limites por pessoa e cota grátis do dia compartilhados entre os números do bot (principal e reserva), na tabela
 * bot_hits (sql/021_bot_shared_limits.sql). Sem isso, quem usa os dois números ganha os limites dos dois.
 * A pessoa entra só como hash. Se o banco falhar, vale o limite em memória desta cópia, para não travar o atendimento.
 */
import { createHash } from 'node:crypto';
import { neon } from '@neondatabase/serverless';
import { DailyQuota, type Quota } from './credits.ts';
import { SenderLimiter } from './request.ts';

/** Mesma pessoa nos dois números: o celular quando o WhatsApp mostra, senão o chat (o @lid é o mesmo nos dois). */
export function personKey(jid: string, phone: string | undefined): string {
  return phone ?? jid;
}

export function hitKeyHash(key: string): string {
  return createHash('sha256').update(`figsom-limite:${key}`).digest('hex');
}

export interface HitStore {
  /** Grava um pedido se houver menos de `max` em `windowMs`. true quando gravou. */
  take(bucket: string, keyHash: string, max: number, windowMs: number): Promise<boolean>;
  /** Pedidos desde a meia-noite de Brasília. */
  countToday(bucket: string, keyHash: string): Promise<number>;
  add(bucket: string, keyHash: string): Promise<void>;
  /** Apaga o que tem mais de 2 dias. */
  prune(): Promise<void>;
  /** Marca um aviso de uma vez só (bot_notices, sql/032_bot_notices.sql). true só na primeira vez desta pessoa. */
  once(bucket: string, keyHash: string): Promise<boolean>;
}

export function createHitStore(databaseUrl: string): HitStore {
  const sql = neon(databaseUrl);
  return {
    async take(bucket, keyHash, max, windowMs) {
      const rows = await sql`
        INSERT INTO bot_hits (bucket, "keyHash")
        SELECT ${bucket}, ${keyHash}
        WHERE (
          SELECT COUNT(*) FROM bot_hits
          WHERE bucket = ${bucket} AND "keyHash" = ${keyHash} AND at > NOW() - make_interval(secs => ${windowMs / 1000})
        ) < ${max}
        RETURNING 1
      `;
      return rows.length > 0;
    },
    async countToday(bucket, keyHash) {
      const rows = await sql`
        SELECT COUNT(*)::int AS n FROM bot_hits
        WHERE bucket = ${bucket} AND "keyHash" = ${keyHash}
          AND at >= date_trunc('day', NOW() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo'
      `;
      return Number(rows[0]?.n ?? 0);
    },
    async add(bucket, keyHash) {
      await sql`INSERT INTO bot_hits (bucket, "keyHash") VALUES (${bucket}, ${keyHash})`;
    },
    async prune() {
      await sql`DELETE FROM bot_hits WHERE at < NOW() - INTERVAL '2 days'`;
    },
    async once(bucket, keyHash) {
      const rows = await sql`
        INSERT INTO bot_notices (bucket, "keyHash") VALUES (${bucket}, ${keyHash})
        ON CONFLICT DO NOTHING
        RETURNING 1
      `;
      return rows.length > 0;
    },
  };
}

type OnError = (message: string) => void;

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Até `max` pedidos por pessoa a cada `windowMs`, contando os dois números. */
export class SharedLimiter {
  private readonly local: SenderLimiter;
  constructor(
    private readonly bucket: string,
    private readonly max: number,
    private readonly windowMs: number,
    private readonly store: HitStore,
    private readonly onError: OnError,
  ) {
    this.local = new SenderLimiter(max, windowMs);
  }

  async take(key: string): Promise<boolean> {
    try {
      return await this.store.take(this.bucket, hitKeyHash(key), this.max, this.windowMs);
    } catch (error) {
      this.onError(`Limite compartilhado (${this.bucket}) falhou, usando o da memória: ${errorText(error)}`);
      return this.local.take(key);
    }
  }
}

/**
 * Aviso que vai uma vez por pessoa, para sempre, contando os dois números. Se o banco falhar, não manda: na dúvida o
 * bot fica quieto, que é o lado seguro contra o bloqueio.
 */
export class OnceNotice {
  constructor(
    private readonly bucket: string,
    private readonly store: HitStore,
    private readonly onError: OnError,
  ) {}

  async take(key: string): Promise<boolean> {
    try {
      return await this.store.once(this.bucket, hitKeyHash(key));
    } catch (error) {
      this.onError(`Aviso de uma vez (${this.bucket}) falhou, não vou mandar: ${errorText(error)}`);
      return false;
    }
  }
}

/** Envios por pessoa por dia, contando os dois números. */
export class SharedDailyQuota implements Quota {
  private readonly local = new DailyQuota();
  constructor(
    private readonly store: HitStore,
    private readonly onError: OnError,
  ) {}

  async left(key: string, limit: number): Promise<number> {
    try {
      return Math.max(0, limit - (await this.store.countToday('free', hitKeyHash(key))));
    } catch (error) {
      this.onError(`Cota compartilhada falhou, usando a da memória: ${errorText(error)}`);
      return this.local.left(key, limit);
    }
  }

  async use(key: string): Promise<void> {
    await this.local.use(key);
    try {
      await this.store.add('free', hitKeyHash(key));
    } catch (error) {
      this.onError(`Não consegui gravar a grátis compartilhada: ${errorText(error)}`);
    }
  }
}

/** Quem cria por link: a conta (vale para o site e o bot) ou, sem conta, o número. */
export function linkSubject(userId: string | undefined, person: string): string {
  return userId ? `user:${userId}` : `tel:${person}`;
}

/** Igual a linkKeyHash de lib/link-quota.ts do site (tests/plan.test.ts confere). */
export function linkKeyHash(subject: string): string {
  return createHash('sha256').update(`figsom-link:${subject}`).digest('hex');
}

/** `ok`: pode criar (`release` devolve a vaga se falhar). Sem `ok`, `used` é a cota toda. */
export type LinkSlot = { ok: true; release: () => Promise<void> } | { ok: false; used: number };

export function createLinkQuota(databaseUrl: string, onError: OnError) {
  const sql = neon(databaseUrl);
  return {
    async take(subject: string, max: number): Promise<LinkSlot> {
      const key = linkKeyHash(subject);
      try {
        const rows = (await sql`SELECT figsom_take_daily('link-dia', ${key}, ${max}) AS at`) as { at: string | null }[];
        const at = rows[0]?.at;
        if (!at) return { ok: false, used: max };
        return {
          ok: true,
          release: async () => {
            try {
              await sql`DELETE FROM bot_hits WHERE bucket = 'link-dia' AND "keyHash" = ${key} AND at = ${at}::timestamptz`;
            } catch (error) {
              onError(`Não consegui devolver a criação por link: ${errorText(error)}`);
            }
          },
        };
      } catch (error) {
        // Sem banco, atende: travar o bot por causa do contador seria pior.
        onError(`Limite de link falhou: ${errorText(error)}`);
        return { ok: true, release: async () => undefined };
      }
    },
  };
}
