#!/usr/bin/env node
// Abre uma página no Chromium, rola até o fim e salva a mídia que ela carrega
// (imagens animadas, áudio, vídeo e pacotes), com um manifest.json no final.
//
// Uso: node coletar.mjs [url] [--saida pasta] [--headless] [--pausa ms]

import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline/promises';

const args = process.argv.slice(2);
const flag = (nome, padrao) => {
  const i = args.indexOf(nome);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : padrao;
};

const URL_ALVO = args.find((a) => /^https?:\/\//.test(a)) ?? 'https://lovecell.com.br/com-som';
const SAIDA = path.resolve(flag('--saida', 'saida'));
const HEADLESS = args.includes('--headless');
const PAUSA_MS = Number(flag('--pausa', '800'));
const TAMANHO_MIN = 2 * 1024; // ignora ícones e pixels de rastreio

const EXTENSOES = /\.(webp|gif|png|apng|was|mp3|ogg|opus|m4a|aac|wav|mp4|webm|zip)(\?|#|$)/i;
const TIPOS = /^(image\/(webp|gif|png|apng)|audio\/|video\/|application\/(zip|octet-stream))/i;

const PASTA_POR_TIPO = (tipo, url) => {
  if (/^audio\//.test(tipo) || /\.(mp3|ogg|opus|m4a|aac|wav)(\?|$)/i.test(url)) return 'audio';
  if (/^video\//.test(tipo) || /\.(mp4|webm)(\?|$)/i.test(url)) return 'video';
  if (/zip/.test(tipo) || /\.(zip|was)(\?|$)/i.test(url)) return 'pacotes';
  return 'imagens';
};

const EXT_POR_TIPO = {
  'image/webp': '.webp', 'image/gif': '.gif', 'image/png': '.png', 'image/apng': '.png',
  'audio/mpeg': '.mp3', 'audio/ogg': '.ogg', 'audio/opus': '.opus', 'audio/mp4': '.m4a',
  'audio/aac': '.aac', 'audio/wav': '.wav', 'video/mp4': '.mp4', 'video/webm': '.webm',
  'application/zip': '.zip',
};

const salvos = new Map(); // hash -> registro
const vistos = new Set(); // urls já processadas
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function nomeArquivo(url, tipo, hash) {
  let base = 'arquivo';
  try {
    base = path.basename(new URL(url).pathname) || base;
  } catch {}
  base = decodeURIComponent(base).replace(/[^\w.\-]+/g, '_').slice(0, 80);
  const ext = path.extname(base) || EXT_POR_TIPO[tipo.split(';')[0]] || '';
  const semExt = path.basename(base, path.extname(base));
  return `${semExt}-${hash.slice(0, 8)}${ext}`;
}

async function guardar(url, tipo, corpo, origem) {
  if (!corpo || corpo.length < TAMANHO_MIN) return;
  const hash = createHash('sha256').update(corpo).digest('hex');
  if (salvos.has(hash)) return;
  const pasta = PASTA_POR_TIPO(tipo, url);
  const nome = nomeArquivo(url, tipo, hash);
  await mkdir(path.join(SAIDA, pasta), { recursive: true });
  await writeFile(path.join(SAIDA, pasta, nome), corpo);
  salvos.set(hash, { arquivo: `${pasta}/${nome}`, url, tipo, bytes: corpo.length, origem });
  console.log(`  + ${pasta}/${nome} (${Math.round(corpo.length / 1024)} KB)`);
}

async function main() {
  console.log(`Abrindo ${URL_ALVO}`);
  console.log(`Salvando em ${SAIDA}\n`);

  const navegador = await chromium.launch({ headless: HEADLESS });
  const contexto = await navegador.newContext({ viewport: { width: 1280, height: 900 } });
  const pagina = await contexto.newPage();

  // 1) Tudo o que a página baixa sozinha
  pagina.on('response', async (resp) => {
    const url = resp.url();
    const tipo = resp.headers()['content-type'] ?? '';
    if (vistos.has(url) || !(TIPOS.test(tipo) || EXTENSOES.test(url))) return;
    vistos.add(url);
    try {
      await guardar(url, tipo, await resp.body(), 'rede');
    } catch {
      vistos.delete(url); // corpo indisponível (redirect, stream); tenta de novo pelo DOM
    }
  });

  await pagina.goto(URL_ALVO, { waitUntil: 'domcontentloaded', timeout: 60_000 });

  if (!HEADLESS) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    await rl.question(
      'Se a página pedir verificação, login ou aceite de cookies, resolva no navegador.\n' +
        'Quando as figurinhas estiverem aparecendo, aperte Enter aqui... ',
    );
    rl.close();
  }

  // 2) Rola até o fim para disparar o carregamento preguiçoso
  console.log('\nRolando a página...');
  let alturaAnterior = 0;
  for (let paradas = 0; paradas < 4; ) {
    await pagina.mouse.wheel(0, 1200);
    await sleep(PAUSA_MS);
    const altura = await pagina.evaluate(() => document.documentElement.scrollHeight);
    paradas = altura === alturaAnterior ? paradas + 1 : 0;
    alturaAnterior = altura;
  }
  await pagina.waitForLoadState('networkidle').catch(() => {});

  // 3) Links e fontes no DOM que a página ainda não baixou
  const candidatos = await pagina.evaluate(() => {
    const urls = new Set();
    const add = (u) => u && urls.add(new URL(u, location.href).href);
    document.querySelectorAll('img, source, video, audio').forEach((el) => {
      add(el.currentSrc || el.src);
      add(el.getAttribute('data-src'));
      (el.srcset || '').split(',').forEach((s) => add(s.trim().split(' ')[0]));
    });
    document.querySelectorAll('a[href]').forEach((a) => add(a.href));
    return [...urls];
  });

  const pendentes = candidatos.filter((u) => EXTENSOES.test(u) && !vistos.has(u));
  if (pendentes.length) console.log(`\nBaixando ${pendentes.length} arquivo(s) encontrados no HTML...`);
  for (const url of pendentes) {
    vistos.add(url);
    try {
      const resp = await contexto.request.get(url, { headers: { referer: URL_ALVO } });
      if (resp.ok()) await guardar(url, resp.headers()['content-type'] ?? '', await resp.body(), 'html');
    } catch (e) {
      console.warn(`  ! falhou ${url}: ${e.message}`);
    }
    await sleep(PAUSA_MS / 2);
  }

  const registros = [...salvos.values()];
  await mkdir(SAIDA, { recursive: true });
  await writeFile(
    path.join(SAIDA, 'manifest.json'),
    JSON.stringify({ fonte: URL_ALVO, coletadoEm: new Date().toISOString(), arquivos: registros }, null, 2),
  );

  const porPasta = registros.reduce((acc, r) => ((acc[r.arquivo.split('/')[0]] = (acc[r.arquivo.split('/')[0]] ?? 0) + 1), acc), {});
  console.log(`\nPronto: ${registros.length} arquivo(s)`, porPasta);
  console.log(`Manifesto: ${path.join(SAIDA, 'manifest.json')}`);

  await navegador.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
