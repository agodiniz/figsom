/** Busca a figurinha publicada: linha no Neon e MP4 no Vercel Blob. */
import { neon } from '@neondatabase/serverless';

export const MAX_SOURCE_BYTES = 8 * 1024 * 1024;

export type StickerSource = { id: string; title: string | null; url: string };

/** Mesma regra do proxy de mídia do site: só HTTPS de uma loja pública do Vercel Blob. */
export function isPublicBlobUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
    return /^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/i.test(url.hostname);
  } catch {
    return false;
  }
}

export function createStickerLookup(databaseUrl: string) {
  const sql = neon(databaseUrl);
  return async function findSticker(id: string): Promise<StickerSource | undefined> {
    const rows = (await sql`
      SELECT id, title, "whatsappUrl", "videoUrl" FROM stickers WHERE id = ${id} LIMIT 1
    `) as { id: string; title: string | null; whatsappUrl: string | null; videoUrl: string }[];
    const row = rows[0];
    if (!row) return undefined;
    const url = row.whatsappUrl || row.videoUrl;
    if (!isPublicBlobUrl(url)) return undefined;
    return { id: row.id, title: row.title, url };
  };
}

/** Baixa o MP4 com tempo limite e teto de tamanho. */
export async function downloadSource(url: string): Promise<Buffer> {
  if (!isPublicBlobUrl(url)) throw new Error('URL fora do Vercel Blob.');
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
