/** Busca a figurinha publicada: linha no Neon e MP4 no Cloudflare R2 (ou no Vercel Blob, as antigas). */
import { neon } from '@neondatabase/serverless';

export const MAX_SOURCE_BYTES = 8 * 1024 * 1024;

export type StickerSource = { id: string; title: string | null; url: string };

/** Mesma regra do proxy de mídia do site: só HTTPS de uma loja pública do Vercel Blob ou de um bucket R2. */
export function isPublicMediaUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
    return /^(?:[a-z0-9-]+\.public\.blob\.vercel-storage\.com|pub-[a-f0-9]{32}\.r2\.dev)$/i.test(url.hostname);
  } catch {
    return false;
  }
}

export function createStickerLookup(databaseUrl: string) {
  const sql = neon(databaseUrl);
  return async function findSticker(id: string): Promise<StickerSource | undefined> {
    const rows = (await sql`
      SELECT id, title, "whatsappUrl", "videoUrl" FROM stickers WHERE id = ${id} AND "hiddenAt" IS NULL LIMIT 1
    `) as { id: string; title: string | null; whatsappUrl: string | null; videoUrl: string }[];
    const row = rows[0];
    if (!row) return undefined;
    const url = row.whatsappUrl || row.videoUrl;
    if (!isPublicMediaUrl(url)) return undefined;
    return { id: row.id, title: row.title, url };
  };
}

/** Baixa o MP4 com tempo limite e teto de tamanho. */
export async function downloadSource(url: string): Promise<Buffer> {
  if (!isPublicMediaUrl(url)) throw new Error('URL fora do armazenamento de mídia.');
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000), redirect: 'error' });
  if (!response.ok || !response.body) throw new Error(`Download falhou: HTTP ${response.status}`);
  const declared = Number(response.headers.get('content-length') ?? '0');
  if (declared > MAX_SOURCE_BYTES) throw new Error('Arquivo grande demais.');
  const chunks: Uint8Array[] = [];
  let total = 0;
  for await (const chunk of response.body) {
    total += chunk.byteLength;
    if (total > MAX_SOURCE_BYTES) throw new Error('Arquivo grande demais.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export type PackSource = { id: string; name: string; stickers: StickerSource[] };

/** Pacote com as figurinhas na ordem em que foram guardadas. Undefined se não existe ou está vazio. Privada de outra pessoa não entra. */
export function createPackLookup(databaseUrl: string, maxStickers = 30) {
  const sql = neon(databaseUrl);
  return async function findPack(id: string): Promise<PackSource | undefined> {
    const rows = (await sql`
      SELECT p.name, s.id, s.title, s."whatsappUrl", s."videoUrl"
      FROM packs p
      JOIN pack_stickers ps ON ps."packId" = p.id
      JOIN stickers s ON s.id = ps."stickerId"
      WHERE p.id = ${id} AND s."hiddenAt" IS NULL AND (NOT s."isPrivate" OR s."userId" IS NULL OR s."userId" = p."userId")
      ORDER BY ps."addedAt" ASC
      LIMIT ${maxStickers}
    `) as { name: string; id: string; title: string | null; whatsappUrl: string | null; videoUrl: string }[];
    if (rows.length === 0) return undefined;
    const stickers = rows
      .map((row) => ({ id: row.id, title: row.title, url: row.whatsappUrl || row.videoUrl }))
      .filter((sticker) => isPublicMediaUrl(sticker.url));
    if (stickers.length === 0) return undefined;
    return { id, name: rows[0]!.name, stickers };
  };
}

/**
 * Id anônimo do PostHog do navegador que tocou em "Receber no WhatsApp", pelo código curto da mensagem
 * (sql/033_bot_refs.sql). Vale 1 dia. Undefined se não achou ou se o banco falhou: o evento fica no id do número.
 */
export function createRefLookup(databaseUrl: string) {
  const sql = neon(databaseUrl);
  return async function findRef(ref: string): Promise<string | undefined> {
    try {
      const rows = (await sql`
        SELECT "distinctId" FROM bot_refs WHERE ref = ${ref} AND at > NOW() - INTERVAL '1 day' LIMIT 1
      `) as { distinctId: string }[];
      return rows[0]?.distinctId;
    } catch {
      return undefined;
    }
  };
}

export type CardSource = { sender: string; stickers: StickerSource[] };

/** Cartão de Natal pago e com link gerado (sql/042_cartao_natal.sql). */
export function createCardLookup(databaseUrl: string) {
  const sql = neon(databaseUrl);
  return async function findCard(code: string): Promise<CardSource | undefined> {
    const rows = (await sql`
      SELECT c.sender, s.id, s.title, s."whatsappUrl", s."videoUrl"
      FROM cards c
      JOIN card_stickers cs ON cs."cardId" = c.id
      JOIN stickers s ON s.id = cs."stickerId"
      WHERE c.code = ${code} AND c."paidAt" IS NOT NULL AND c."publishedAt" IS NOT NULL
        AND s."hiddenAt" IS NULL AND (NOT s."isPrivate" OR s."userId" = c."userId")
      ORDER BY cs.position
    `) as { sender: string; id: string; title: string | null; whatsappUrl: string | null; videoUrl: string }[];
    const stickers = rows
      .map((row) => ({ id: row.id, title: row.title, url: row.whatsappUrl || row.videoUrl }))
      .filter((sticker) => isPublicMediaUrl(sticker.url));
    if (stickers.length === 0) return undefined;
    return { sender: rows[0]!.sender, stickers };
  };
}
