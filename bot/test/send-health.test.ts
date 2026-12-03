import assert from 'node:assert/strict';
import test from 'node:test';
import { SendHealth } from '../src/send-health.ts';

function setup(options: { strikes?: number; ackMs?: number } = {}) {
  let clock = 0;
  const changes: [boolean, string][] = [];
  const health = new SendHealth({
    strikes: options.strikes ?? 3,
    ackMs: options.ackMs ?? 20,
    retryMs: 1_000,
    now: () => clock,
    onChange: (healthy, reason) => changes.push([healthy, reason]),
  });
  return { health, changes, advance: (ms: number) => (clock += ms) };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test('saúde do envio: três conversas seguidas sem entrega tiram o número', async () => {
  const { health, changes } = setup();
  health.sent('m1', 'a');
  await wait(40); // a: sem entrega no prazo
  health.sent('m2', 'b');
  health.delivered('m2');
  health.failed('c');
  health.failed('d');
  assert.equal(health.healthy(), true, 'b entregou no meio: ainda não são três seguidas');
  health.failed('e');
  assert.equal(health.healthy(), false);
  assert.match(changes.at(-1)![1], /3 conversas seguidas/);
  health.stop();
});

test('saúde do envio: a mesma conversa falhando várias vezes conta uma vez só', () => {
  const { health } = setup();
  for (let i = 0; i < 10; i++) health.failed('pacote');
  assert.equal(health.healthy(), true);
  health.stop();
});

test('saúde do envio: conta restrita sai na hora; volta em teste e uma falha tira de novo', () => {
  const { health, changes, advance } = setup();
  health.sent('m1', 'a');
  health.rejected('m1', true);
  assert.equal(health.healthy(), false);
  assert.deepEqual(changes[0], [false, 'conta restrita pelo WhatsApp']);

  advance(1_000);
  assert.equal(health.healthy(), true, 'depois de retryMs volta em teste');
  health.failed('b');
  assert.equal(health.healthy(), false, 'em teste, uma falha basta');

  advance(1_000);
  assert.equal(health.healthy(), true);
  health.sent('m2', 'c');
  health.delivered('m2');
  health.failed('d');
  assert.equal(health.healthy(), true, 'entrega confirmada encerra o teste');
  health.stop();
});

test('saúde do envio: entrega atrasada traz o número de volta', () => {
  const { health } = setup({ strikes: 1, ackMs: 10_000 });
  health.sent('m1', 'a');
  health.failed('b');
  assert.equal(health.healthy(), false);
  health.delivered('m1');
  assert.equal(health.healthy(), true);
  health.stop();
});
