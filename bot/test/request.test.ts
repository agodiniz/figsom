import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  JobQueue, loginLinkText, LruCache, parseLoginCode, parsePhoneCode, phoneConfirmedText, SEND_LIMIT_SHORT_TEXT, packShortText, parseStickerCode, parseStickerRef, SenderLimiter,
} from '../src/request.ts';

const ID = '3f2b8c1e-9a4d-4e2f-8b7c-1d2e3f4a5b6c';

test('lê o código FIG-<uuid> no meio da frase', () => {
  assert.equal(parseStickerCode(`Quero esta figurinha com som 🔊 FIG-${ID}`), ID);
  assert.equal(parseStickerCode(`fig-${ID.toUpperCase()}`), ID);
});

test('ignora texto sem código válido', () => {
  assert.equal(parseStickerCode('oi'), undefined);
  assert.equal(parseStickerCode('FIG-123'), undefined);
  assert.equal(parseStickerCode(`XFIG-${ID}`), undefined);
});

test('limite por chat usa janela deslizante', () => {
  const limiter = new SenderLimiter(2, 1000);
  assert.equal(limiter.take('a', 0), true);
  assert.equal(limiter.take('a', 10), true);
  assert.equal(limiter.take('a', 20), false);
  assert.equal(limiter.take('b', 20), true);
  assert.equal(limiter.take('a', 1001), true);
});

test('cache LRU descarta o menos usado', () => {
  const cache = new LruCache<number>(2);
  cache.set('a', 1);
  cache.set('b', 2);
  cache.get('a');
  cache.set('c', 3);
  assert.equal(cache.get('b'), undefined);
  assert.equal(cache.get('a'), 1);
  assert.equal(cache.get('c'), 3);
});

test('fila recusa pedido duplicado do mesmo chat e respeita o teto', async () => {
  const queue = new JobQueue(2);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  assert.equal(queue.add('a', () => gate), 'queued');
  assert.equal(queue.add('a', async () => undefined), 'duplicate');
  assert.equal(queue.add('b', async () => undefined), 'queued');
  assert.equal(queue.add('c', async () => undefined), 'full');
  release();
  await queue.idle();
  assert.equal(queue.add('a', async () => undefined), 'queued');
  await queue.idle();
});

test('o texto que o site escreve é o que o bot entende', async () => {
  const { stickerRequestText } = await import('../../lib/whatsapp-bot.ts');
  assert.equal(parseStickerCode(stickerRequestText(ID)), ID);
  assert.equal(parseStickerRef(stickerRequestText(ID)), undefined);
  assert.equal(parseStickerCode(stickerRequestText(ID, 'ab12cd34')), ID);
  assert.equal(parseStickerRef(stickerRequestText(ID, 'ab12cd34')), 'ab12cd34');
});

test('the site ref only counts right after the sticker code and with 8 characters', () => {
  assert.equal(parseStickerRef(`#ab12cd34 FIG-${ID}`), undefined);
  assert.equal(parseStickerRef(`FIG-${ID} #ab12cd3`), undefined);
  assert.equal(parseStickerRef(`FIG-${ID} #ab12cd345`), undefined);
  assert.equal(parseStickerRef(`FIG-${ID} #AB12CD34`), 'ab12cd34');
});

test('pack code is read from the site text and does not match a sticker code', async () => {
  const { packDoneText, parsePackCode } = await import('../src/request.ts');
  assert.equal(parsePackCode(`Quero as figurinhas do pacote "Memes" 🔊 PACOTE-${ID}`), ID);
  assert.equal(parsePackCode(`pacote-${ID.toUpperCase()}`), ID);
  assert.equal(parsePackCode(`FIG-${ID}`), undefined);
  assert.equal(parseStickerCode(`PACOTE-${ID}`), undefined);
  assert.match(packDoneText(3, 3), /completo/);
  assert.match(packDoneText(2, 3), /2 de 3/);
});

test('reads the WhatsApp confirmation code from the site message', async () => {
  const { parsePhoneCode } = await import('../src/request.ts');
  assert.equal(parsePhoneCode('Quero confirmar meu WhatsApp na minha conta ✅ CONFIRMAR-abcd234xyz'), 'ABCD234XYZ');
  assert.equal(parsePhoneCode('CONFIRMAR-ABC'), undefined);
  // Sem 0, 1, I, L e O no alfabeto do código.
  assert.equal(parsePhoneCode('CONFIRMAR-ABCD0OXYZ1'), undefined);
  assert.equal(parsePhoneCode('oi'), undefined);
  const { phoneConfirmText } = await import('../../lib/phone-code.ts');
  assert.equal(parsePhoneCode(phoneConfirmText('HJKMNPQR29')), 'HJKMNPQR29');
});

test('a pack that stops carries the plan link only when asked to', () => {
  assert.match(packShortText(2, 5, 'https://figsom.com/plano?de=bot'), /acabaram seus créditos.*\/plano\?de=bot/);
  assert.doesNotMatch(packShortText(2, 5), /https?:/);
  assert.doesNotMatch(SEND_LIMIT_SHORT_TEXT, /https?:/);
  assert.match(packShortText(50, 60, undefined, true), /uso justo/);
});

test('código de entrada do site não se confunde com o de confirmação', () => {
  assert.equal(parseLoginCode('Oi! Quero entrar ✅ entrar-abcd234xyz'), 'ABCD234XYZ');
  assert.equal(parsePhoneCode('ENTRAR-ABCD234XYZ'), undefined);
  assert.equal(parseLoginCode('CONFIRMAR-ABCD234XYZ'), undefined);
  assert.equal(parseLoginCode('ENTRAR-ABCD'), undefined);
  assert.equal(parseLoginCode('vou entrar no site'), undefined);
});

test('a resposta do código de entrada avisa quem não pediu', () => {
  assert.match(loginLinkText('https://x.test/whatsapp/t'), /https:\/\/x\.test\/whatsapp\/t.*Se não foi você que pediu, ignore/s);
});

test('confirmação de conta sem e-mail não mostra endereço', () => {
  const text = phoneConfirmedText('Sem nome', '', 'https://x.test', 5);
  assert.match(text, /confirmado na sua conta/);
  assert.doesNotMatch(text, /Sem|@/);
});
