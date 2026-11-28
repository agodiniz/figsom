import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isPublicBlobUrl } from '../src/source.ts';

test('só aceita URL pública do Vercel Blob', () => {
  assert.equal(isPublicBlobUrl('https://abc123.public.blob.vercel-storage.com/stickers/x.mp4'), true);
  assert.equal(isPublicBlobUrl('http://abc123.public.blob.vercel-storage.com/x.mp4'), false);
  assert.equal(isPublicBlobUrl('https://evil.com/abc.public.blob.vercel-storage.com'), false);
  assert.equal(isPublicBlobUrl('https://abc.public.blob.vercel-storage.com.evil.com/x'), false);
  assert.equal(isPublicBlobUrl('https://user:pw@abc.public.blob.vercel-storage.com/x'), false);
  assert.equal(isPublicBlobUrl('nao é url'), false);
});
