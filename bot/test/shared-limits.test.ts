import assert from 'node:assert/strict';
import test from 'node:test';
import { hitKeyHash, personKey, SharedDailyQuota, SharedLimiter, type HitStore } from '../src/shared-limits.ts';

/** Banco de mentira: os dois números usam a mesma instância. */
function memoryStore(): HitStore & { rows: { bucket: string; keyHash: string }[]; broken: boolean } {
  const store = {
    rows: [] as { bucket: string; keyHash: string }[],
    broken: false,
    async take(bucket: string, keyHash: string, max: number) {
      if (store.broken) throw new Error('banco fora');
      if (store.rows.filter((r) => r.bucket === bucket && r.keyHash === keyHash).length >= max) return false;
      store.rows.push({ bucket, keyHash });
      return true;
    },
    async countToday(bucket: string, keyHash: string) {
      if (store.broken) throw new Error('banco fora');
      return store.rows.filter((r) => r.bucket === bucket && r.keyHash === keyHash).length;
    },
    async add(bucket: string, keyHash: string) {
      if (store.broken) throw new Error('banco fora');
      store.rows.push({ bucket, keyHash });
    },
    async prune() {},
  };
  return store;
}

test('limites compartilhados: os dois números somam os pedidos da mesma pessoa', async () => {
  const store = memoryStore();
  const principal = new SharedLimiter('sticker', 2, 60_000, store, () => undefined);
  const reserva = new SharedLimiter('sticker', 2, 60_000, store, () => undefined);
  assert.equal(await principal.take('5511912345678'), true);
  assert.equal(await reserva.take('5511912345678'), true);
  assert.equal(await reserva.take('5511912345678'), false);
  assert.equal(await principal.take('5511900000000'), true);
  assert.ok(store.rows.every((r) => !r.keyHash.includes('5511')), 'o número só entra como hash');
});

test('limites compartilhados: banco fora usa a memória e avisa', async () => {
  const store = memoryStore();
  store.broken = true;
  const errors: string[] = [];
  const limiter = new SharedLimiter('sticker', 1, 60_000, store, (message) => errors.push(message));
  assert.equal(await limiter.take('a'), true);
  assert.equal(await limiter.take('a'), false);
  assert.equal(errors.length, 2);
});

test('cota grátis compartilhada: grátis usada num número some no outro', async () => {
  const store = memoryStore();
  const principal = new SharedDailyQuota(2, store, () => undefined);
  const reserva = new SharedDailyQuota(2, store, () => undefined);
  await principal.use('5511912345678');
  assert.equal(await reserva.left('5511912345678'), 1);
  await reserva.use('5511912345678');
  assert.equal(await principal.left('5511912345678'), 0);
  assert.equal(await principal.left('outra'), 2);
});

test('pessoa: o celular quando aparece, senão o chat', () => {
  assert.equal(personKey('123@lid', '5511912345678'), '5511912345678');
  assert.equal(personKey('123@lid', undefined), '123@lid');
  assert.notEqual(hitKeyHash('a'), hitKeyHash('b'));
});
