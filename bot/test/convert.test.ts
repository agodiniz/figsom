import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { audioArgs, convertSticker, LADDER, MAX_ANIMATED_BYTES, stepFilter, webpArgs } from '../src/convert.ts';
import { inspectWebp, readStickerMetadata } from '../src/webp.ts';

function hasFfmpeg(): boolean {
  try {
    const encoders = execFileSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' });
    return /\slibwebp_anim\s/.test(encoders) && /\slibopus\s/.test(encoders);
  } catch {
    return false;
  }
}

test('degraus menores reduzem e ampliam de volta para 512', () => {
  assert.equal(stepFilter(LADDER[0]!).includes('flags=area'), false);
  assert.match(stepFilter(LADDER[3]!), /scale=384:384:flags=area,scale=512:512:flags=bicubic/);
  assert.match(stepFilter(LADDER[0]!), /^fps=15,.*crop=512:512/);
});

test('argumentos do ffmpeg: Opus mono 48 kHz em Ogg e WebP animado em loop', () => {
  const audio = audioArgs('in.mp4', 4.5, 'out.ogg');
  assert.deepEqual(audio.slice(audio.indexOf('-c:a'), audio.indexOf('-c:a') + 2), ['-c:a', 'libopus']);
  assert.ok(audio.includes('48000') && audio.includes('ogg'));
  assert.ok(audio.join(' ').includes('afade=t=out:st=4.380'));
  const webp = webpArgs('in.mp4', 4.5, LADDER[0]!, 'out.webp');
  assert.ok(webp.includes('libwebp_anim'));
  assert.deepEqual(webp.slice(webp.indexOf('-loop'), webp.indexOf('-loop') + 2), ['-loop', '0']);
});

const fixture = fileURLToPath(new URL('../../e2e/fixtures/sample.mp4', import.meta.url));

test('converte o MP4 de exemplo em WebP animado 512×512 com Opus', { skip: !hasFfmpeg() && 'ffmpeg com libwebp_anim e libopus não instalado' }, async () => {
  const result = await convertSticker(readFileSync(fixture), { packName: 'FigSom', publisher: 'teste' });
  const info = inspectWebp(result.sticker);
  assert.equal(info.animated, true);
  assert.equal(info.width, 512);
  assert.equal(info.height, 512);
  assert.ok(result.sticker.length <= MAX_ANIMATED_BYTES);
  assert.equal(readStickerMetadata(result.sticker)?.['sticker-pack-name'], 'FigSom');
  if (result.audio) assert.equal(result.audio.subarray(0, 4).toString('ascii'), 'OggS');
  else assert.ok(result.silentReason);
});

test('o início vira -ss antes da entrada', () => {
  const webp = webpArgs('in.mp4', 5, LADDER[0]!, 'out.webp', 42);
  assert.ok(webp.indexOf('-ss') < webp.indexOf('-i'));
  assert.equal(webp[webp.indexOf('-ss') + 1], '42.000');
  assert.equal(audioArgs('in.mp4', 5, 'out.ogg').includes('-ss'), false);
});

test('recusa um início depois do fim do vídeo', { skip: !hasFfmpeg() && 'ffmpeg com libwebp_anim e libopus não instalado' }, async () => {
  await assert.rejects(
    convertSticker(readFileSync(fixture), { packName: 'FigSom', publisher: 'teste' }, { start: 600 }),
    /não dá para começar/,
  );
});
