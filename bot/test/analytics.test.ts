import assert from 'node:assert/strict';
import test from 'node:test';
import { anonymousId, createAnalytics } from '../src/analytics.ts';

test('a WhatsApp without account gets a stable id that does not carry the number', () => {
  const id = anonymousId('5511912345678');
  assert.equal(id, anonymousId('5511912345678'));
  assert.notEqual(id, anonymousId('5511912345679'));
  assert.match(id, /^wa_[0-9a-f]{24}$/);
  assert.ok(!id.includes('5511912345678'));
});

test('events go with the account id when there is one, and nothing is sent without a key', async () => {
  const sent: { url: string; body: Record<string, unknown> }[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url, body: JSON.parse(String(init.body)) });
    return new Response('{}');
  }) as typeof fetch;
  try {
    createAnalytics(undefined).capture('figurinha_enviada_bot', { person: 'x' });
    const analytics = createAnalytics('phc_test', 'https://eu.i.posthog.com/', undefined, { cota_base: 1 });
    await analytics.capture('figurinha_enviada_bot', { userId: 'u1', person: '5511912345678' }, { com_selo: false });
    await analytics.capture('limite_gratis_mostrado', { person: '5511912345678' }, { tinha_conta: false });
  } finally {
    globalThis.fetch = original;
  }
  assert.equal(sent.length, 3);
  assert.equal(sent[0]!.url, 'https://eu.i.posthog.com/i/v0/e/');
  assert.equal(sent[0]!.body.event, '$identify');
  assert.equal(sent[0]!.body.distinct_id, 'u1');
  assert.equal((sent[0]!.body.properties as Record<string, unknown>).$anon_distinct_id, anonymousId('5511912345678'));
  assert.equal(sent[1]!.body.event, 'figurinha_enviada_bot');
  assert.equal(sent[1]!.body.distinct_id, 'u1');
  assert.deepEqual((sent[1]!.body.properties as Record<string, unknown>).com_selo, false);
  assert.equal((sent[1]!.body.properties as Record<string, unknown>).cota_base, 1);
  assert.equal(sent[2]!.body.distinct_id, anonymousId('5511912345678'));
  assert.equal((sent[2]!.body.properties as Record<string, unknown>).$process_person_profile, false);
  assert.ok(!JSON.stringify(sent).includes('5511912345678'));
});

test('a person without account linked to the site goes with the browser id, and the account still wins', async () => {
  const sent: Record<string, unknown>[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    return new Response('{}');
  }) as typeof fetch;
  try {
    const analytics = createAnalytics('phc_test');
    analytics.linkSite('5511912345678', '0193-browser-id');
    await analytics.capture('limite_gratis_mostrado', { person: '5511912345678' });
    await analytics.capture('limite_gratis_mostrado', { person: '5511900000000' });
    await analytics.capture('figurinha_enviada_bot', { userId: 'u1', person: '5511912345678' });
  } finally {
    globalThis.fetch = original;
  }
  assert.equal(sent[0]!.distinct_id, '0193-browser-id');
  assert.equal(sent[1]!.distinct_id, anonymousId('5511900000000'));
  assert.equal(sent.at(-1)!.distinct_id, 'u1');
});
