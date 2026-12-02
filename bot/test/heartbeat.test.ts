import assert from 'node:assert/strict';
import test from 'node:test';
import { Heartbeat } from '../src/heartbeat.ts';

test('sinal de vida: bate ao conectar, repete e para ao cair; erro não derruba o bot', async () => {
  let beats = 0;
  const errors: string[] = [];
  const heart = new Heartbeat(async () => {
    beats += 1;
    if (beats === 2) throw new Error('banco fora');
  }, (message) => errors.push(message), 10);
  heart.start();
  await new Promise((resolve) => setTimeout(resolve, 55));
  heart.stop();
  const total = beats;
  assert.ok(total >= 3);
  assert.deepEqual(errors, ['Sinal de vida falhou: banco fora']);
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(beats, total);
});
