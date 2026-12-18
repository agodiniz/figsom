import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { convertSticker, LADDER, webpArgs } from '../src/convert.ts';
import { needsWatermark, type Account } from '../src/credits.ts';
import { isTraceId, newTraceId, requesterHash } from '../src/trace.ts';
import { addStickerMetadata, inspectWebp, readStickerMetadata } from '../src/webp.ts';

const account = (balance: number): Account => ({ userId: 'u1', balance, freeToday: 0, plan: false });

test('marca em todo envio grátis, com ou sem conta: só crédito (e o plano antigo) sai sem', () => {
  const account = { userId: 'u', balance: 0, freeToday: 0, plan: false };
  assert.equal(needsWatermark({ kind: 'free', left: 1 }), true);
  assert.equal(needsWatermark({ kind: 'none', hasAccount: false, used: 1 }), true);
  assert.equal(needsWatermark({ kind: 'free', left: 1, account }), true);
  assert.equal(needsWatermark({ kind: 'plan', account }), false);
  assert.equal(needsWatermark({ kind: 'credit', account }), false);
});

test('com selo, o overlay vem depois da redução do degrau', () => {
  const plain = webpArgs('in.mp4', 5, LADDER[4]!, 'out.webp');
  assert.ok(plain.includes('-vf') && !plain.includes('-filter_complex'));
  const marked = webpArgs('in.mp4', 5, LADDER[4]!, 'out.webp', 0, 'selo.png');
  const graph = marked[marked.indexOf('-filter_complex') + 1]!;
  assert.ok(graph.indexOf('scale=512:512:flags=bicubic') < graph.indexOf('overlay'));
  assert.match(graph, /overlay=0:0.*format=yuv420p\[out\]$/);
  assert.ok(marked.indexOf('selo.png') > marked.indexOf('in.mp4'));
});

test('código de rastreio vai no EXIF e troca a cada envio', () => {
  const id = newTraceId();
  assert.ok(isTraceId(id));
  assert.equal(isTraceId('nada'), false);
  assert.notEqual(newTraceId(), id);
  assert.equal(requesterHash('5511987654321'), requesterHash('5511987654321'));
  assert.notEqual(requesterHash('5511987654321'), requesterHash('551187654321'));
});

function hasFfmpeg(): boolean {
  try {
    return /\slibwebp_anim\s/.test(execFileSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' }));
  } catch {
    return false;
  }
}

test('figurinha com selo continua 512×512 animada, e o código troca sem refazer', { skip: !hasFfmpeg() && 'ffmpeg com libwebp_anim não instalado' }, async () => {
  const fixture = readFileSync(fileURLToPath(new URL('../../e2e/fixtures/sample.mp4', import.meta.url)));
  const selo = fileURLToPath(new URL('../assets/selo.png', import.meta.url));
  const result = await convertSticker(fixture, { packName: 'FigSom' }, { watermark: selo });
  const info = inspectWebp(result.sticker);
  assert.equal(info.width, 512);
  assert.ok(info.animated);
  const id = newTraceId();
  const stamped = addStickerMetadata(result.sticker, { packName: 'FigSom', packId: id });
  assert.equal(readStickerMetadata(stamped)?.['sticker-pack-id'], id);
  assert.equal(inspectWebp(stamped).frames, info.frames);
});
