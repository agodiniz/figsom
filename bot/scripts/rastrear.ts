/**
 * De onde saiu uma figurinha que está circulando.
 *
 *   npm run rastrear -- figurinha.webp                 lê o código de rastreio do arquivo e mostra o envio
 *   npm run rastrear -- figurinha.webp 5511987654321   também confere se foi esse número que pediu
 *
 * O arquivo é o .webp da figurinha recebida no WhatsApp (no celular: salvar ou encaminhar para você mesmo e
 * exportar; no computador: WhatsApp Web, "Baixar"). Precisa de DATABASE_URL, como o bot.
 */
import { readFileSync } from 'node:fs';
import { phoneCandidates } from '../src/credits.ts';
import { createTraceLog, isTraceId, requesterHash } from '../src/trace.ts';
import { readStickerMetadata } from '../src/webp.ts';

const [file, phone] = process.argv.slice(2);
if (!file) {
  console.error('Uso: npm run rastrear -- figurinha.webp [número com DDI e DDD]');
  process.exit(1);
}
const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  console.error('Falta DATABASE_URL.');
  process.exit(1);
}

let meta: Record<string, unknown> | undefined;
try {
  meta = readStickerMetadata(readFileSync(file));
} catch {
  meta = undefined;
}
const traceId = meta?.['sticker-pack-id'];
if (!isTraceId(traceId)) {
  console.log('Esse arquivo não tem código de rastreio do Figurinhas com áudio.');
  console.log('Ou não saiu do bot, ou foi enviado antes do rastreio existir, ou passou por outro app que refez o arquivo.');
  process.exit(2);
}

const row = await createTraceLog(databaseUrl).find(traceId);
if (!row) {
  console.log(`Código ${traceId}: sem registro (envio com mais de 6 meses, ou o registro falhou na hora).`);
  process.exit(2);
}

console.log(`Código de rastreio: ${row.traceId}`);
console.log(`Enviada em:         ${new Date(row.createdAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`);
console.log(`Origem:             ${row.origin}${row.note ? ` (${row.note})` : ''}`);
console.log(`Figurinha do feed:  ${row.stickerId ? `${row.stickerId}${row.title ? ` "${row.title}"` : ''}` : 'nenhuma (link ou já apagada)'}`);
console.log(`Conta que pediu:    ${row.userId ? `${row.name ?? '?'} <${row.email ?? '?'}> (${row.userId})` : 'nenhuma (número sem conta)'}`);
console.log(`Com selo:           ${row.watermarked ? 'sim' : 'não'}`);
if (phone) {
  const digits = phone.replace(/\D/g, '');
  const match = phoneCandidates(digits).some((candidate) => requesterHash(candidate) === row.requesterHash);
  console.log(`Pedido pelo número ${digits}: ${match ? 'SIM' : 'não'}`);
}
