import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  decryptSnapshot, encryptSnapshot, SessionStore, sessionConfigFromEnv,
  type ObjectStore, type PutCondition, type StoredObject,
} from '../src/session-store.ts';

/** R2 em memória, com a mesma regra de PUT condicional. */
class FakeStore implements ObjectStore {
  objects = new Map<string, StoredObject>();
  private version = 0;
  failGets = false;
  async get(key: string) {
    if (this.failGets) throw new Error('R2 GET 500');
    return this.objects.get(key) ?? null;
  }
  async put(key: string, body: Buffer, condition?: PutCondition) {
    const current = this.objects.get(key);
    if (condition?.ifNoneMatch && current) return false;
    if (condition?.ifMatch && current?.etag !== condition.ifMatch) return false;
    this.objects.set(key, { body, etag: `"v${++this.version}"` });
    return true;
  }
  async delete(key: string) {
    this.objects.delete(key);
  }
}

const KEY = randomBytes(32);
const PREFIX = 'pasta-secreta/p0';
const FAST = { lockTtlMs: 200, renewMs: 40, retryMs: 10, saveEveryMs: 20, lockWaitMs: 300, prevEveryMs: 0 };

async function tempDir(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'figsom-sessao-'));
}

function make(store: FakeStore, dir: string, extra: Partial<ConstructorParameters<typeof SessionStore>[0]> = {}) {
  return new SessionStore({ store, prefix: PREFIX, key: KEY, dir, ...FAST, ...extra });
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test('cifra: abre com a chave certa, recusa chave errada e arquivo alterado', () => {
  const sealed = encryptSnapshot(Buffer.from('segredo'), KEY);
  assert.equal(decryptSnapshot(sealed, KEY).toString(), 'segredo');
  assert.ok(!sealed.includes('segredo'));
  assert.throws(() => decryptSnapshot(sealed, randomBytes(32)));
  const tampered = Buffer.from(sealed);
  const last = tampered.length - 1;
  tampered.writeUInt8(tampered.readUInt8(last) ^ 1, last);
  assert.throws(() => decryptSnapshot(tampered, KEY));
  assert.throws(() => decryptSnapshot(Buffer.from('lixo'), KEY));
});

test('configuração: desligada sem SESSION_STORE; com ele, cobra o que falta e confere a chave e a pasta', () => {
  const base = {
    SESSION_STORE: 'r2', R2_ACCOUNT_ID: 'a', R2_ACCESS_KEY_ID: 'b', R2_SECRET_ACCESS_KEY: 'c', R2_BUCKET: 'd',
    SESSION_KEY: KEY.toString('base64'), SESSION_PATH: '_bot-0123456789abcdef',
  };
  assert.equal(sessionConfigFromEnv({}, 0), null);
  const config = sessionConfigFromEnv(base, 1);
  assert.equal(config?.name, 'p1');
  assert.equal(config?.lockWaitMs, 120_000);
  assert.throws(() => sessionConfigFromEnv({ ...base, SESSION_KEY: undefined }, 0), /SESSION_KEY/);
  assert.throws(() => sessionConfigFromEnv({ ...base, SESSION_KEY: 'curta' }, 0), /32 bytes/);
  assert.throws(() => sessionConfigFromEnv({ ...base, SESSION_PATH: 'sessao' }, 0), /SESSION_PATH/);
  assert.throws(() => sessionConfigFromEnv({ ...base, SESSION_STORE: 's3' }, 0), /não existe/);
});

test('salva a pasta cifrada, e uma cópia nova restaura os mesmos arquivos', async () => {
  const store = new FakeStore();
  const dirA = await tempDir();
  const dirB = await tempDir();
  try {
    await writeFile(join(dirA, 'creds.json'), '{"id":1}');
    await writeFile(join(dirA, 'session-x.json'), '{"s":1}');
    const a = make(store, dirA);
    await a.acquire();
    assert.equal(await a.restore(), 'local');
    await a.save();
    const sealed = store.objects.get(`${PREFIX}/estado.enc`)!.body;
    assert.ok(!sealed.toString('latin1').includes('creds'));
    await a.close();

    const b = make(store, dirB);
    await b.acquire();
    assert.equal(await b.restore(), 'remota');
    assert.equal(await readFile(join(dirB, 'creds.json'), 'utf8'), '{"id":1}');
    assert.equal(await readFile(join(dirB, 'session-x.json'), 'utf8'), '{"s":1}');
    await b.close();
  } finally {
    await rm(dirA, { recursive: true, force: true });
    await rm(dirB, { recursive: true, force: true });
  }
});

test('o que muda na pasta sobe sozinho; sem mudança não regrava', async () => {
  const store = new FakeStore();
  const dir = await tempDir();
  try {
    await writeFile(join(dir, 'creds.json'), '1');
    const s = make(store, dir);
    await s.acquire();
    await s.restore();
    s.start();
    await wait(80);
    const first = store.objects.get(`${PREFIX}/estado.enc`)!.etag;
    await wait(80);
    assert.equal(store.objects.get(`${PREFIX}/estado.enc`)!.etag, first);
    await writeFile(join(dir, 'session-novo.json'), '2');
    await wait(120);
    assert.notEqual(store.objects.get(`${PREFIX}/estado.enc`)!.etag, first);
    await s.close();
    const copy = await tempDir();
    const other = make(store, copy);
    await other.acquire();
    await other.restore();
    assert.deepEqual((await readdir(copy)).sort(), ['creds.json', 'session-novo.json']);
    await other.close();
    await rm(copy, { recursive: true, force: true });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('o R2 vence a pasta local, e arquivo local que não está no R2 é apagado', async () => {
  const store = new FakeStore();
  const dirA = await tempDir();
  const dirB = await tempDir();
  try {
    await writeFile(join(dirA, 'creds.json'), 'remoto');
    const a = make(store, dirA);
    await a.acquire();
    await a.restore();
    await a.close();
    await writeFile(join(dirB, 'creds.json'), 'velho');
    await writeFile(join(dirB, 'sobra.json'), 'x');
    const b = make(store, dirB);
    await b.acquire();
    await b.restore();
    assert.equal(await readFile(join(dirB, 'creds.json'), 'utf8'), 'remoto');
    assert.deepEqual(await readdir(dirB), ['creds.json']);
    await b.close();
  } finally {
    await rm(dirA, { recursive: true, force: true });
    await rm(dirB, { recursive: true, force: true });
  }
});

test('principal corrompida: usa a anterior; as duas ruins: lança e não apaga nada', async () => {
  const store = new FakeStore();
  const dir = await tempDir();
  try {
    await writeFile(join(dir, 'creds.json'), 'v1');
    const a = make(store, dir);
    await a.acquire();
    await a.restore();
    await a.save();
    await writeFile(join(dir, 'creds.json'), 'v2');
    await a.save();
    await a.close();
    assert.ok(store.objects.has(`${PREFIX}/estado.prev`));

    store.objects.get(`${PREFIX}/estado.enc`)!.body = Buffer.from('corrompido');
    const b = make(store, await tempDir());
    await b.acquire();
    assert.equal(await b.restore(), 'anterior');
    await b.close();

    store.objects.get(`${PREFIX}/estado.prev`)!.body = Buffer.from('corrompido');
    const c = make(store, await tempDir());
    await c.acquire();
    await assert.rejects(c.restore(), /Confira a SESSION_KEY/);
    assert.ok(store.objects.has(`${PREFIX}/estado.enc`));
    await c.close();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('chave errada não abre a sessão e não a sobrescreve', async () => {
  const store = new FakeStore();
  const dir = await tempDir();
  try {
    await writeFile(join(dir, 'creds.json'), 'v1');
    const a = make(store, dir);
    await a.acquire();
    await a.restore();
    await a.close();
    const before = store.objects.get(`${PREFIX}/estado.enc`)!.body;
    const wrong = make(store, await tempDir(), { key: randomBytes(32) });
    await wrong.acquire();
    await assert.rejects(wrong.restore());
    await wrong.close();
    assert.ok(store.objects.get(`${PREFIX}/estado.enc`)!.body.equals(before));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('sem creds.json não salva (pareamento incompleto não substitui uma sessão boa)', async () => {
  const store = new FakeStore();
  const dir = await tempDir();
  try {
    await writeFile(join(dir, 'pre-key-1.json'), '1');
    const s = make(store, dir);
    await s.acquire();
    await s.restore();
    await s.save();
    assert.equal(store.objects.has(`${PREFIX}/estado.enc`), false);
    await s.close();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('trava: a segunda cópia espera a primeira soltar e depois assume', async () => {
  const store = new FakeStore();
  const a = make(store, await tempDir(), { owner: 'a' });
  const b = make(store, await tempDir(), { owner: 'b', lockWaitMs: 2000 });
  await a.acquire();
  let got = false;
  const waiting = b.acquire().then(() => { got = true; });
  await wait(100);
  assert.equal(got, false);
  await a.close();
  await waiting;
  assert.equal(got, true);
  await b.close();
});

test('trava: sem soltar, a segunda desiste depois de lockWaitMs', async () => {
  const store = new FakeStore();
  const a = make(store, await tempDir(), { owner: 'a' });
  const b = make(store, await tempDir(), { owner: 'b', lockWaitMs: 60 });
  await a.acquire();
  await assert.rejects(b.acquire(), /Outra cópia/);
  await a.close();
});

test('trava vencida (cópia que morreu sem soltar) pode ser tomada', async () => {
  const store = new FakeStore();
  await store.put(`${PREFIX}/lock.json`, Buffer.from(JSON.stringify({ owner: 'morta', expires: Date.now() - 1 })));
  const b = make(store, await tempDir(), { owner: 'b' });
  await b.acquire();
  await b.close();
});

test('trava perdida: avisa e para de gravar', async () => {
  const store = new FakeStore();
  const dir = await tempDir();
  try {
    await writeFile(join(dir, 'creds.json'), 'v1');
    let lost = 0;
    const a = make(store, dir, { owner: 'a', onLost: () => { lost += 1; } });
    await a.acquire();
    await a.restore();
    await a.save();
    // outra cópia toma a trava no meio
    const lock = store.objects.get(`${PREFIX}/lock.json`)!;
    await store.put(`${PREFIX}/lock.json`, Buffer.from(JSON.stringify({ owner: 'b', expires: Date.now() + 10_000 })), { ifMatch: lock.etag });
    await wait(120);
    assert.equal(lost, 1);
    const frozen = store.objects.get(`${PREFIX}/estado.enc`)!.etag;
    await writeFile(join(dir, 'creds.json'), 'v2');
    await a.save();
    assert.equal(store.objects.get(`${PREFIX}/estado.enc`)!.etag, frozen);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('R2 fora do ar por pouco tempo não derruba; por muito tempo, sim', async () => {
  const store = new FakeStore();
  let lost = 0;
  const a = make(store, await tempDir(), { owner: 'a', lockTtlMs: 300, renewMs: 30, onLost: () => { lost += 1; } });
  await a.acquire();
  store.failGets = true;
  await wait(100);
  assert.equal(lost, 0);
  await wait(300);
  assert.equal(lost, 1);
});

test('loggedOut: isola a sessão em invalidada/, esvazia a pasta local e deixa o próximo início pedir QR', async () => {
  const store = new FakeStore();
  const dir = await tempDir();
  try {
    await writeFile(join(dir, 'creds.json'), 'v1');
    const a = make(store, dir);
    await a.acquire();
    await a.restore();
    await a.save();
    await a.invalidate();
    assert.equal(store.objects.has(`${PREFIX}/estado.enc`), false);
    assert.equal(store.objects.has(`${PREFIX}/estado.prev`), false);
    assert.ok([...store.objects.keys()].some((key) => key.startsWith(`${PREFIX}/invalidada/`)));
    assert.deepEqual(await readdir(dir), []);
    const next = make(store, dir);
    await next.acquire();
    assert.equal(await next.restore(), 'vazia');
    await next.close();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('push troca a sessão do R2 pela local e guarda a antiga como anterior', async () => {
  const store = new FakeStore();
  const dir = await tempDir();
  try {
    await writeFile(join(dir, 'creds.json'), 'v1');
    const a = make(store, dir);
    await a.acquire();
    await a.push();
    const first = store.objects.get(`${PREFIX}/estado.enc`)!.body;
    await writeFile(join(dir, 'creds.json'), 'v2');
    await a.push();
    assert.ok(store.objects.get(`${PREFIX}/estado.prev`)!.body.equals(first));
    await a.close();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
