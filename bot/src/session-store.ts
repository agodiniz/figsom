/**
 * Sessão do WhatsApp guardada no R2, para um deploy novo não pedir QR de novo.
 *
 * - A pasta AUTH_DIR (os JSON do Baileys) vira UM objeto cifrado (AES-256-GCM) no bucket: nunca fica uma sessão pela metade.
 * - Uma trava (lock.json, com PUT condicional) deixa só uma cópia do bot no comando. A cópia nova espera a velha
 *   salvar e soltar a trava; sem isso as duas se derrubam (connectionReplaced) e gravam chaves por cima uma da outra.
 * - A pasta do bucket é a mesma das imagens, que é pública: por isso o objeto é cifrado e o caminho leva um trecho
 *   aleatório (SESSION_PATH). Quem tiver o arquivo sem a SESSION_KEY não lê nada.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { hostname } from 'node:os';
import { join } from 'node:path';
import { AwsClient } from 'aws4fetch';

/** Objeto do bucket. `etag` serve para a gravação condicional da trava. */
export type StoredObject = { body: Buffer; etag: string };
export type PutCondition = { ifMatch?: string; ifNoneMatch?: boolean };

export interface ObjectStore {
  get(key: string): Promise<StoredObject | null>;
  /** false = a condição falhou (alguém gravou antes). Outros erros lançam. */
  put(key: string, body: Buffer, condition?: PutCondition): Promise<boolean>;
  delete(key: string): Promise<void>;
}

export type R2Credentials = { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string };

export function createR2Store(credentials: R2Credentials): ObjectStore {
  const client = new AwsClient({
    accessKeyId: credentials.accessKeyId,
    secretAccessKey: credentials.secretAccessKey,
    service: 's3',
    region: 'auto',
  });
  const url = (key: string) => `https://${credentials.accountId}.r2.cloudflarestorage.com/${credentials.bucket}/${key}`;
  return {
    async get(key) {
      const response = await client.fetch(url(key));
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`R2 GET ${response.status}`);
      return { body: Buffer.from(await response.arrayBuffer()), etag: response.headers.get('etag') ?? '' };
    },
    async put(key, body, condition) {
      const bytes = new Uint8Array(body);
      const headers: Record<string, string> = { 'Content-Type': 'application/octet-stream' };
      if (condition?.ifMatch) headers['If-Match'] = condition.ifMatch;
      if (condition?.ifNoneMatch) headers['If-None-Match'] = '*';
      // Só a assinatura vem do aws4fetch; os bytes vão no init para o fetch mandar o Content-Length.
      const signed = await client.sign(url(key), { method: 'PUT', body: bytes, headers });
      const response = await fetch(signed.url, { method: 'PUT', headers: signed.headers, body: bytes });
      if (response.status === 412) return false;
      if (!response.ok) throw new Error(`R2 PUT ${response.status}`);
      return true;
    },
    async delete(key) {
      const response = await client.fetch(url(key), { method: 'DELETE' });
      if (!response.ok && response.status !== 404) throw new Error(`R2 DELETE ${response.status}`);
    },
  };
}

// ---- Cifra --------------------------------------------------------------------------------------------------

const MAGIC = Buffer.from('FSS1');

export function encryptSnapshot(plain: Buffer, key: Buffer): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), body]);
}

/** Lança se a chave estiver errada ou o arquivo tiver sido alterado ou cortado. */
export function decryptSnapshot(data: Buffer, key: Buffer): Buffer {
  if (data.length < MAGIC.length + 12 + 16 || !data.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('formato desconhecido');
  const iv = data.subarray(4, 16);
  const tag = data.subarray(16, 32);
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data.subarray(32)), decipher.final()]);
}

// ---- Configuração -------------------------------------------------------------------------------------------

export type SessionConfig = R2Credentials & { key: Buffer; path: string; name: string; lockWaitMs: number };

/**
 * null = recurso desligado (SESSION_STORE vazio). Com SESSION_STORE=r2, falta ou valor ruim lança com a lista do que
 * arrumar: o bot não deve subir achando que a sessão está protegida quando não está.
 */
export function sessionConfigFromEnv(env: Record<string, string | undefined>, priority: number): SessionConfig | null {
  const mode = env.SESSION_STORE?.trim();
  if (!mode) return null;
  if (mode !== 'r2') throw new Error(`SESSION_STORE=${mode} não existe. Use r2 ou deixe vazio.`);
  const get = (name: string) => env[name]?.trim() || '';
  const required = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET', 'SESSION_KEY', 'SESSION_PATH'];
  const missing = required.filter((name) => !get(name));
  if (missing.length) throw new Error(`Faltam variáveis para a sessão no R2: ${missing.join(', ')}.`);
  const key = Buffer.from(get('SESSION_KEY'), 'base64');
  if (key.length !== 32) throw new Error('SESSION_KEY precisa ser 32 bytes em base64 (openssl rand -base64 32).');
  const path = get('SESSION_PATH').replace(/^\/+|\/+$/g, '');
  if (!/^[A-Za-z0-9_-]{16,}$/.test(path))
    throw new Error('SESSION_PATH precisa ter 16+ letras, números, _ ou - (um nome aleatório, não adivinhável).');
  const name = get('SESSION_NAME') || `p${priority}`;
  if (!/^[A-Za-z0-9_-]+$/.test(name)) throw new Error('SESSION_NAME só aceita letras, números, _ e -.');
  const wait = Number(get('SESSION_LOCK_WAIT_S') || 120);
  if (!Number.isFinite(wait) || wait < 0) throw new Error('SESSION_LOCK_WAIT_S inválido.');
  return {
    accountId: get('R2_ACCOUNT_ID'),
    accessKeyId: get('R2_ACCESS_KEY_ID'),
    secretAccessKey: get('R2_SECRET_ACCESS_KEY'),
    bucket: get('R2_BUCKET'),
    key,
    path,
    name,
    lockWaitMs: wait * 1000,
  };
}

// ---- Sessão -------------------------------------------------------------------------------------------------

export type SessionStoreOptions = {
  store: ObjectStore;
  /** Pasta do bucket desta sessão, sem barra no fim (ex.: _bot-ab12…/p0). */
  prefix: string;
  key: Buffer;
  /** Pasta local do Baileys (AUTH_DIR). */
  dir: string;
  log?: (message: string) => void;
  /** Chamado quando a trava se perde: outra cópia assumiu, ou o R2 ficou fora tempo demais. */
  onLost?: () => void;
  owner?: string;
  lockWaitMs?: number;
  lockTtlMs?: number;
  renewMs?: number;
  /** Espera entre tentativas de pegar a trava. */
  retryMs?: number;
  /** De quanto em quanto tempo confere se a pasta mudou. */
  saveEveryMs?: number;
  /** A cópia "anterior" só é trocada depois deste tempo, para poder voltar a uma sessão que ainda era boa. */
  prevEveryMs?: number;
};

export type RestoreResult = 'remota' | 'anterior' | 'local' | 'vazia';

type Lock = { owner: string; expires: number };

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class SessionStore {
  readonly owner: string;
  private readonly store: ObjectStore;
  private readonly prefix: string;
  private readonly key: Buffer;
  private readonly dir: string;
  private readonly log: (message: string) => void;
  private readonly onLost: () => void;
  private readonly lockWaitMs: number;
  private readonly lockTtlMs: number;
  private readonly renewMs: number;
  private readonly retryMs: number;
  private readonly saveEveryMs: number;
  private readonly prevEveryMs: number;
  private held = false;
  private closed = false;
  private lastRenewOk = 0;
  private renewTimer: NodeJS.Timeout | undefined;
  private saveTimer: NodeJS.Timeout | undefined;
  private saving: Promise<void> = Promise.resolve();
  private lastSignature = '';
  private lastHash = '';
  private lastBody: Buffer | null = null;
  private lastPrevAt = 0;

  constructor(options: SessionStoreOptions) {
    this.store = options.store;
    this.prefix = options.prefix.replace(/\/+$/, '');
    this.key = options.key;
    this.dir = options.dir;
    this.log = options.log ?? (() => {});
    this.onLost = options.onLost ?? (() => {});
    this.owner = options.owner ?? `${hostname()}-${process.pid}-${randomBytes(4).toString('hex')}`;
    this.lockWaitMs = options.lockWaitMs ?? 120_000;
    this.lockTtlMs = options.lockTtlMs ?? 60_000;
    this.renewMs = options.renewMs ?? 20_000;
    this.retryMs = options.retryMs ?? 3_000;
    this.saveEveryMs = options.saveEveryMs ?? 3_000;
    this.prevEveryMs = options.prevEveryMs ?? 5 * 60_000;
  }

  private objectKey(name: string): string {
    return `${this.prefix}/${name}`;
  }

  // -- Trava --

  /** Espera a trava ficar livre (a cópia velha soltando no SIGTERM) e a pega. Lança se passar de lockWaitMs. */
  async acquire(): Promise<void> {
    const deadline = Date.now() + this.lockWaitMs;
    let warned = false;
    for (;;) {
      if (await this.tryLock()) break;
      if (Date.now() >= deadline) throw new Error('Outra cópia do bot continua com a sessão. Confira se só uma está rodando.');
      if (!warned) {
        this.log('Outra cópia está com a sessão. Esperando ela terminar...');
        warned = true;
      }
      await sleep(this.retryMs);
    }
    this.held = true;
    this.lastRenewOk = Date.now();
    this.renewTimer = setInterval(() => void this.renew(), this.renewMs);
    this.renewTimer.unref();
  }

  private async tryLock(): Promise<boolean> {
    const current = await this.store.get(this.objectKey('lock.json'));
    const next = Buffer.from(JSON.stringify({ owner: this.owner, expires: Date.now() + this.lockTtlMs } satisfies Lock));
    if (!current) return this.store.put(this.objectKey('lock.json'), next, { ifNoneMatch: true });
    const lock = parseLock(current.body);
    if (lock && lock.owner !== this.owner && lock.expires > Date.now()) return false;
    return this.store.put(this.objectKey('lock.json'), next, { ifMatch: current.etag });
  }

  private async renew(): Promise<void> {
    if (!this.held) return;
    try {
      if (await this.tryLock()) {
        this.lastRenewOk = Date.now();
        return;
      }
      this.lose('outra cópia assumiu a sessão');
    } catch (error) {
      // R2 fora do ar: segue enquanto a trava ainda vale para os outros (com uma margem antes de vencer).
      if (Date.now() - this.lastRenewOk > this.lockTtlMs - Math.min(10_000, this.lockTtlMs / 5)) this.lose(`o R2 ficou fora do ar (${errorText(error)})`);
    }
  }

  private lose(reason: string): void {
    if (!this.held) return;
    this.held = false;
    clearInterval(this.renewTimer);
    clearInterval(this.saveTimer);
    this.log(`Perdi a trava da sessão: ${reason}.`);
    this.onLost();
  }

  private async release(): Promise<void> {
    clearInterval(this.renewTimer);
    if (!this.held) return;
    this.held = false;
    const current = await this.store.get(this.objectKey('lock.json'));
    const lock = current && parseLock(current.body);
    if (current && lock && lock.owner === this.owner) {
      // Vence agora, mas só se ninguém regravou no meio: a próxima cópia entra na hora.
      const expired = Buffer.from(JSON.stringify({ owner: this.owner, expires: 0 } satisfies Lock));
      await this.store.put(this.objectKey('lock.json'), expired, { ifMatch: current.etag });
    }
  }

  // -- Restaurar --

  /**
   * Baixa a sessão do R2 para a pasta local, trocando o que houver nela. Sem sessão no R2 mas com uma pasta local
   * válida, a local vale e sobe no primeiro salvamento. Se o R2 tem sessão e nenhuma das duas cópias abre (chave
   * errada, por exemplo), lança: seguir adiante com a pasta vazia apagaria a sessão boa no próximo salvamento.
   */
  async restore(): Promise<RestoreResult> {
    const main = await this.store.get(this.objectKey('estado.enc'));
    const prev = main ? await this.store.get(this.objectKey('estado.prev')) : null;
    let result: RestoreResult = 'vazia';
    let loaded: { files: Map<string, Buffer>; body: Buffer } | null = null;
    if (main) {
      try {
        loaded = { files: this.unpack(main.body), body: main.body };
        result = 'remota';
      } catch (error) {
        this.log(`A sessão principal do R2 não abriu (${errorText(error)}). Tentando a anterior.`);
        if (!prev) throw new Error(`A sessão do R2 não abriu (${errorText(error)}) e não há cópia anterior. Confira a SESSION_KEY.`);
        try {
          loaded = { files: this.unpack(prev.body), body: prev.body };
          result = 'anterior';
        } catch (prevError) {
          throw new Error(`Nenhuma cópia da sessão no R2 abriu (${errorText(prevError)}). Confira a SESSION_KEY.`);
        }
      }
    }
    if (loaded) {
      await this.writeDir(loaded.files);
      this.lastBody = loaded.body;
      this.lastHash = hashFiles(loaded.files);
      // A anterior só avança quando a principal estava boa; senão a boa seria sobrescrita.
      this.lastPrevAt = result === 'remota' ? 0 : Date.now();
      this.lastSignature = await this.signature();
      return result;
    }
    const local = await this.readDir();
    return local.has('creds.json') ? 'local' : 'vazia';
  }

  // -- Salvar --

  /** Começa a conferir a pasta a cada saveEveryMs e a subir o que mudou. */
  start(): void {
    clearInterval(this.saveTimer);
    this.saveTimer = setInterval(() => void this.save().catch((error) => this.log(`Não consegui salvar a sessão no R2: ${errorText(error)}`)), this.saveEveryMs);
    this.saveTimer.unref();
  }

  /** Sobe a pasta se mudou. Chamadas seguidas entram em fila, uma por vez. */
  save(): Promise<void> {
    const run = this.saving.then(() => this.saveNow());
    this.saving = run.catch(() => {});
    return run;
  }

  private async saveNow(): Promise<void> {
    if (!this.held) return;
    const signature = await this.signature();
    if (signature === this.lastSignature) return;
    const files = await this.readDir();
    // Sem creds.json não há sessão (pareamento ainda não terminou): não vale sobrescrever uma boa.
    if (!files.has('creds.json')) return;
    const hash = hashFiles(files);
    if (hash !== this.lastHash) {
      const body = encryptSnapshot(packFiles(files), this.key);
      if (this.lastBody && Date.now() - this.lastPrevAt >= this.prevEveryMs) {
        await this.store.put(this.objectKey('estado.prev'), this.lastBody);
        this.lastPrevAt = Date.now();
      }
      if (!this.held) return;
      await this.store.put(this.objectKey('estado.enc'), body);
      this.lastBody = body;
      this.lastHash = hash;
    }
    this.lastSignature = signature;
  }

  /** Sobe a pasta local por cima do que houver no R2 (que vira a cópia anterior). Para o script sessao:enviar. */
  async push(): Promise<void> {
    if (!this.held) throw new Error('sem a trava da sessão');
    const files = await this.readDir();
    if (!files.has('creds.json')) throw new Error('a pasta local não tem creds.json');
    const current = await this.store.get(this.objectKey('estado.enc'));
    if (current) await this.store.put(this.objectKey('estado.prev'), current.body);
    const body = encryptSnapshot(packFiles(files), this.key);
    await this.store.put(this.objectKey('estado.enc'), body);
    this.lastBody = body;
    this.lastHash = hashFiles(files);
    this.lastSignature = await this.signature();
  }

  /** Para o bot: salva o que faltar e solta a trava, para a próxima cópia entrar. */
  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.saveTimer);
    try {
      await this.save();
    } catch (error) {
      this.log(`Não consegui salvar a sessão ao sair: ${errorText(error)}`);
    }
    await this.release().catch((error) => this.log(`Não consegui soltar a trava: ${errorText(error)}`));
  }

  /**
   * O celular desconectou o bot: a sessão não presta mais. Guarda uma cópia em invalidada/ (para investigar), tira
   * a de uso e esvazia a pasta local, senão o próximo início a subiria de volta.
   */
  async invalidate(): Promise<void> {
    clearInterval(this.saveTimer);
    await this.saving.catch(() => {});
    const main = await this.store.get(this.objectKey('estado.enc'));
    if (main) {
      await this.store.put(this.objectKey(`invalidada/${new Date().toISOString().replace(/[:.]/g, '-')}.enc`), main.body);
      await this.store.delete(this.objectKey('estado.enc'));
    }
    await this.store.delete(this.objectKey('estado.prev'));
    await this.writeDir(new Map());
    this.lastBody = null;
    this.lastHash = '';
    this.lastSignature = '';
    await this.release().catch(() => {});
  }

  // -- Pasta local --

  private unpack(data: Buffer): Map<string, Buffer> {
    const parsed = JSON.parse(decryptSnapshot(data, this.key).toString('utf8')) as { v?: number; files?: Record<string, string> };
    if (parsed.v !== 1 || !parsed.files) throw new Error('versão desconhecida');
    const files = new Map<string, Buffer>();
    for (const [name, content] of Object.entries(parsed.files)) {
      if (!safeName(name)) throw new Error(`nome de arquivo inválido: ${name}`);
      files.set(name, Buffer.from(content, 'base64'));
    }
    return files;
  }

  private async readDir(): Promise<Map<string, Buffer>> {
    const files = new Map<string, Buffer>();
    for (const name of await this.listDir()) files.set(name, await readFile(join(this.dir, name)));
    return files;
  }

  private async listDir(): Promise<string[]> {
    try {
      const entries = await readdir(this.dir, { withFileTypes: true });
      return entries.filter((entry) => entry.isFile() && safeName(entry.name)).map((entry) => entry.name).sort();
    } catch {
      return [];
    }
  }

  private async writeDir(files: Map<string, Buffer>): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    for (const name of await this.listDir()) if (!files.has(name)) await rm(join(this.dir, name), { force: true });
    for (const [name, content] of files) await writeFile(join(this.dir, name), content);
  }

  /** Nome, tamanho e hora de cada arquivo: acusa mudança sem ler o conteúdo. */
  private async signature(): Promise<string> {
    const parts: string[] = [];
    for (const name of await this.listDir()) {
      try {
        const info = await stat(join(this.dir, name));
        parts.push(`${name}:${info.size}:${info.mtimeMs}`);
      } catch {
        // apagado entre a listagem e o stat: a próxima conferência pega
      }
    }
    return parts.join('|');
  }
}

function parseLock(body: Buffer): Lock | null {
  try {
    const lock = JSON.parse(body.toString('utf8')) as Partial<Lock>;
    return typeof lock.owner === 'string' && typeof lock.expires === 'number' ? { owner: lock.owner, expires: lock.expires } : null;
  } catch {
    return null;
  }
}

/** O Baileys grava arquivos soltos na pasta. Nada de subpasta nem de caminho. */
function safeName(name: string): boolean {
  return name.length > 0 && name.length < 256 && !name.includes('/') && !name.includes('\\') && name !== '.' && name !== '..';
}

function packFiles(files: Map<string, Buffer>): Buffer {
  const out: Record<string, string> = {};
  for (const name of [...files.keys()].sort()) out[name] = files.get(name)!.toString('base64');
  return Buffer.from(JSON.stringify({ v: 1, files: out }));
}

function hashFiles(files: Map<string, Buffer>): string {
  const hash = createHash('sha256');
  for (const name of [...files.keys()].sort()) hash.update(name).update('\0').update(files.get(name)!).update('\0');
  return hash.digest('hex');
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function createSessionStore(
  config: SessionConfig,
  dir: string,
  hooks: { log: (message: string) => void; onLost: () => void },
): SessionStore {
  return new SessionStore({
    store: createR2Store(config),
    prefix: `${config.path}/${config.name}`,
    key: config.key,
    dir,
    lockWaitMs: config.lockWaitMs,
    log: hooks.log,
    onLost: hooks.onLost,
  });
}
