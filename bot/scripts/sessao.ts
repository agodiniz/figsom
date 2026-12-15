/**
 * Mexe na sessão do WhatsApp guardada no R2 (SESSION_STORE=r2 no .env, ver src/session-store.ts).
 *
 *   npm run sessao:enviar            sobe a pasta AUTH_DIR (pareie localmente e mande para o servidor usar)
 *   npm run sessao:enviar -- --forcar   troca uma sessão que já existe no R2
 *   npm run sessao:baixar            baixa a sessão do R2 para AUTH_DIR (cópia de segurança ou teste local)
 *
 * Os dois pegam a trava: com o bot rodando em outro lugar, esperam ele sair (ou desistem depois de SESSION_LOCK_WAIT_S).
 */
import { existsSync, readdirSync } from 'node:fs';
import { createR2Store, SessionStore, sessionConfigFromEnv } from '../src/session-store.ts';
import { parsePriority } from '../src/heartbeat.ts';

const AUTH_DIR = process.env.AUTH_DIR || './sessao';
const [command, ...flags] = process.argv.slice(2);
const force = flags.includes('--forcar');

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

if (command !== 'enviar' && command !== 'baixar') fail('Uso: sessao.ts enviar [--forcar] | baixar [--forcar]');

let config;
try {
  config = sessionConfigFromEnv(process.env, parsePriority(process.env.BOT_PRIORITY));
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
if (!config) fail('Defina SESSION_STORE=r2 (e as variáveis da sessão) no .env. Veja .env.example.');

const store = createR2Store(config);
const prefix = `${config.path}/${config.name}`;
const session = new SessionStore({
  store,
  prefix,
  key: config.key,
  dir: AUTH_DIR,
  lockWaitMs: config.lockWaitMs,
  log: (message) => console.log(message),
  onLost: () => fail('Perdi a trava da sessão. Nada mais foi gravado.'),
});

try {
  await session.acquire();
  const remote = await store.get(`${prefix}/estado.enc`);
  if (command === 'enviar') {
    if (!existsSync(`${AUTH_DIR}/creds.json`)) fail(`Não há sessão em "${AUTH_DIR}" (falta creds.json). Rode o bot e leia o QR antes.`);
    if (remote && !force) fail('Já existe uma sessão no R2. Use --forcar para trocar pela de "' + AUTH_DIR + '".');
    await session.push();
    console.log(`Sessão enviada ao R2 (${prefix}).`);
  } else {
    if (!remote) fail('Não há sessão no R2 para baixar.');
    const hasLocal = existsSync(AUTH_DIR) && readdirSync(AUTH_DIR).length > 0;
    if (hasLocal && !force) fail(`"${AUTH_DIR}" já tem arquivos. Use --forcar para trocar pelo que está no R2.`);
    console.log(`Sessão do R2 baixada para "${AUTH_DIR}": ${await session.restore()}.`);
  }
} catch (error) {
  console.error('Falhou:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await session.close();
}
