import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isPublicMediaUrl } from '../src/source.ts';

test('só aceita URL pública do Vercel Blob ou do R2', () => {
  assert.equal(isPublicMediaUrl('https://abc123.public.blob.vercel-storage.com/stickers/x.mp4'), true);
  assert.equal(isPublicMediaUrl('http://abc123.public.blob.vercel-storage.com/x.mp4'), false);
  assert.equal(isPublicMediaUrl('https://evil.com/abc.public.blob.vercel-storage.com'), false);
  assert.equal(isPublicMediaUrl('https://abc.public.blob.vercel-storage.com.evil.com/x'), false);
  assert.equal(isPublicMediaUrl('https://user:pw@abc.public.blob.vercel-storage.com/x'), false);
  assert.equal(isPublicMediaUrl('nao é url'), false);
  assert.equal(isPublicMediaUrl('https://pub-0123456789abcdef0123456789abcdef.r2.dev/stickers/x.mp4'), true);
  assert.equal(isPublicMediaUrl('https://pub-curto.r2.dev/x.mp4'), false);
  assert.equal(isPublicMediaUrl('https://pub-0123456789abcdef0123456789abcdef.r2.dev.evil.com/x.mp4'), false);
});
