import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findLink, youtubeStart } from '../src/link-download.ts';
import { parseLinkRequest, parseTime } from '../src/request.ts';
import { linkRequestText } from '../../lib/whatsapp-bot.ts';

test('reconhece links de TikTok, Instagram e YouTube', () => {
  assert.equal(findLink('olha https://vm.tiktok.com/ZMabc123/ kkk')?.platform, 'tiktok');
  assert.equal(findLink('https://www.instagram.com/reel/C1a2b3/?igsh=x')?.platform, 'instagram');
  assert.equal(findLink('https://youtu.be/dQw4w9WgXcQ?t=42')?.platform, 'youtube');
  assert.equal(findLink('https://www.youtube.com/shorts/dQw4w9WgXcQ')?.platform, 'youtube');
  assert.equal(findLink('(https://youtu.be/dQw4w9WgXcQ).')?.url, 'https://youtu.be/dQw4w9WgXcQ');
  assert.equal(findLink('https://exemplo.com/video.mp4'), undefined);
  assert.equal(findLink('https://tiktok.com.golpe.net/x'), undefined);
});

test('lê o tempo em vários formatos', () => {
  assert.equal(parseTime('42'), 42);
  assert.equal(parseTime('42s'), 42);
  assert.equal(parseTime('0:42'), 42);
  assert.equal(parseTime('1:02:03'), 3723);
  assert.equal(parseTime('0:75'), undefined);
  assert.equal(youtubeStart('https://youtu.be/dQw4w9WgXcQ?t=1m2s'), 62);
});

test('pedido por link com e sem início', () => {
  assert.deepEqual(parseLinkRequest('0:42 https://youtu.be/dQw4w9WgXcQ'), {
    link: { url: 'https://youtu.be/dQw4w9WgXcQ', platform: 'youtube' }, start: 42,
  });
  const fromUrl = parseLinkRequest('https://youtu.be/dQw4w9WgXcQ?t=90');
  assert.ok(fromUrl && !('error' in fromUrl) && fromUrl.start === 90);
  const plain = parseLinkRequest('https://www.instagram.com/reel/C1a2b3/');
  assert.ok(plain && !('error' in plain) && plain.start === 0);
  assert.ok('error' in (parseLinkRequest('0:99 https://youtu.be/dQw4w9WgXcQ') ?? {}));
  assert.equal(parseLinkRequest('oi'), undefined);
});

test('o texto que o site manda é entendido pelo bot', () => {
  const text = linkRequestText('https://vm.tiktok.com/ZMabc123/', '0:03');
  const parsed = parseLinkRequest(text);
  assert.ok(parsed && !('error' in parsed));
  assert.equal(parsed.link.platform, 'tiktok');
  assert.equal(parsed.start, 3);
});
