/**
 * Código de rastreio de cada figurinha enviada.
 *
 * Cada envio leva um código aleatório no campo "sticker-pack-id" do EXIF do WebP (webp.ts). O WhatsApp
 * encaminha a figurinha com o mesmo arquivo, então o código vai junto. Aqui o código fica ligado ao envio:
 * qual figurinha, a conta (se houver) e um hash do número que pediu. Com o arquivo de uma figurinha que está
 * circulando, `npm run rastrear -- arquivo.webp` mostra de onde ela saiu (pedido de remoção, ordem judicial,
 * abuso). Nada pessoal vai dentro do arquivo, só o código. Os envios somem depois de 6 meses.
 */
import { createHash, randomUUID } from 'node:crypto';
import { neon } from '@neondatabase/serverless';

export type Origin = 'site' | 'pacote' | 'link';

export type SendRecord = {
  traceId: string;
  stickerId?: string;
  userId?: string;
  /** Número do WhatsApp, ou o chat quando o WhatsApp não mostra o número. Só o hash é gravado. */
  requester: string;
  origin: Origin;
  /** Nome do pacote ou rede do link. */
  note?: string;
  watermarked: boolean;
};

export type TraceRow = {
  traceId: string;
  stickerId: string | null;
  title: string | null;
  userId: string | null;
  name: string | null;
  email: string | null;
  requesterHash: string;
  origin: Origin;
  note: string | null;
  watermarked: boolean;
  createdAt: string;
};

export const newTraceId = (): string => randomUUID();

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isTraceId = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);

/** Hash do número (ou do chat). Para conferir um número suspeito, `npm run rastrear -- --numero 55119...`. */
export function requesterHash(requester: string): string {
  return createHash('sha256').update(`figsom-envio:${requester}`).digest('hex');
}

export type TraceLog = {
  record(send: SendRecord): Promise<void>;
  find(traceId: string): Promise<TraceRow | undefined>;
};

export function createTraceLog(databaseUrl: string): TraceLog {
  const sql = neon(databaseUrl);
  return {
    async record(send) {
      await sql`
        INSERT INTO sticker_sends ("traceId", "stickerId", "userId", "requesterHash", origin, note, watermarked)
        VALUES (
          ${send.traceId}, (SELECT id FROM stickers WHERE id = ${send.stickerId ?? null}),
          (SELECT id FROM "user" WHERE id = ${send.userId ?? null}), ${requesterHash(send.requester)},
          ${send.origin}, ${send.note?.slice(0, 120) ?? null}, ${send.watermarked}
        )
      `;
      if (Math.random() < 0.02) await sql`DELETE FROM sticker_sends WHERE "createdAt" < NOW() - INTERVAL '6 months'`;
    },
    async find(traceId) {
      const rows = (await sql`
        SELECT s."traceId", s."stickerId", st.title, s."userId", u.name, u.email, s."requesterHash", s.origin,
               s.note, s.watermarked, s."createdAt"
        FROM sticker_sends s
        LEFT JOIN stickers st ON st.id = s."stickerId"
        LEFT JOIN "user" u ON u.id = s."userId"
        WHERE s."traceId" = ${traceId}
      `) as TraceRow[];
      return rows[0];
    },
  };
}
