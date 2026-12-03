import assert from 'node:assert/strict';
import test from 'node:test';
import { botNumberFromId, Heartbeat, parsePriority } from '../src/heartbeat.ts';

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

test('número do bot sai do id do Baileys, com ou sem aparelho', () => {
  assert.equal(botNumberFromId('5588997139425:12@s.whatsapp.net'), '5588997139425');
  assert.equal(botNumberFromId('5511912345678@s.whatsapp.net'), '5511912345678');
  assert.equal(botNumberFromId('123@lid'), null);
  assert.equal(botNumberFromId(undefined), null);
});

test('prioridade: 0 por padrão, inteiros de 0 a 100', () => {
  assert.equal(parsePriority(undefined), 0);
  assert.equal(parsePriority('1'), 1);
  assert.equal(parsePriority('-1'), 0);
  assert.equal(parsePriority('abc'), 0);
  assert.equal(parsePriority('1.5'), 0);
});
