#!/usr/bin/env node
// Lê saida/manifest.json, converte cada vídeo com som para o formato da galeria
// (MP4 512x512 até 8 s, versão WhatsApp até 5 s, capa JPEG), envia ao Vercel Blob
// e grava na tabela stickers. Usa DATABASE_URL e BLOB_READ_WRITE_TOKEN do .env.local
// do Figsom.
//
// Uso: node publicar.mjs [--saida pasta] [--categoria slug] [--dry-run] [--limite n]

import { put, del } from '@vercel/blob';
import { neon } from '@neondatabase/serverless';
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ_FIGSOM = path.resolve(AQUI, '../..');

const args = process.argv.slice(2);
const flag = (nome, padrao) => {
  const i = args.indexOf(nome);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : padrao;
};

const SAIDA = path.resolve(flag('--saida', 'saida'));
const CATEGORIA = flag('--categoria', 'memes');
const LIMITE = Number(flag('--limite', 'Infinity'));
const DRY_RUN = args.includes('--dry-run');

// Mesmos limites de lib/constants.ts e lib/sticker-versions.ts
const MAX_SEGUNDOS = 8;
const MAX_SEGUNDOS_WA = 5;
const MIN_SEGUNDOS = 0.4;
const MAX_VIDEO_BYTES = 3_500_000;
const MAX_CAPA_BYTES = 400_000;
const CATEGORIAS = [
  'memes', 'reacoes', 'bom-dia', 'amor', 'futebol', 'musica',
  'filmes-series', 'desenhos', 'animais', 'outros',
];

const FILTRO = "crop='min(iw,ih)':'min(iw,ih)',scale=512:512:flags=bicubic,setsar=1,format=yuv420p";
const FLAGS_VIDEO = [
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '28', '-maxrate', '700k', '-bufsize', '1400k',
  '-pix_fmt', 'yuv420p', '-profile:v', 'baseline', '-level', '3.1', '-bf', '0',
  '-c:a', 'aac', '-b:a', '96k', '-ac', '2', '-ar', '44100', '-movflags', '+faststart',
];

function carregarEnv() {
  for (const nome of ['.env.local', '.env']) {
    const arquivo = path.join(RAIZ_FIGSOM, nome);
    if (existsSync(arquivo)) process.loadEnvFile(arquivo);
  }
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  const banco = process.env.DATABASE_URL?.trim();
  if (!DRY_RUN && (!token || !banco)) {
    throw new Error(`Faltam BLOB_READ_WRITE_TOKEN e/ou DATABASE_URL em ${RAIZ_FIGSOM}/.env.local`);
  }
  return { token, sql: banco ? neon(banco) : null };
}

// Parâmetros que só servem de cache-buster não mudam a figurinha.
const PARAMS_DESCARTAVEIS = /^(v|ver|version|t|ts|timestamp|_|cb|cache|rev)$/i;
function normalizarUrl(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    u.hash = '';
    for (const chave of [...u.searchParams.keys()]) {
      if (PARAMS_DESCARTAVEIS.test(chave)) u.searchParams.delete(chave);
    }
    u.searchParams.sort();
    return u.href;
  } catch {
    return url;
  }
}

async function garantirColunas(sql) {
  // Mesmo conteúdo de sql/005_sticker_source.sql, para não depender de rodar npm run migrate.
  await sql`ALTER TABLE stickers ADD COLUMN IF NOT EXISTS "sourceHash" TEXT`;
  await sql`ALTER TABLE stickers ADD COLUMN IF NOT EXISTS "sourceUrl" TEXT`;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS stickers_source_hash_key ON stickers ("sourceHash") WHERE "sourceHash" IS NOT NULL`;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS stickers_source_url_key ON stickers ("sourceUrl") WHERE "sourceUrl" IS NOT NULL`;
}

async function jaPublicados(sql) {
  const hashes = new Set();
  const urls = new Set();
  if (!sql) return { hashes, urls };
  try {
    const linhas = await sql`
      SELECT "sourceHash", "sourceUrl" FROM stickers
      WHERE "sourceHash" IS NOT NULL OR "sourceUrl" IS NOT NULL
    `;
    for (const l of linhas) {
      if (l.sourceHash) hashes.add(l.sourceHash);
      if (l.sourceUrl) urls.add(l.sourceUrl);
    }
  } catch (e) {
    if (!DRY_RUN) throw e;
    console.warn('(dry-run) Não consegui ler o que já foi publicado; as colunas de origem ainda não existem.');
  }
  return { hashes, urls };
}

async function sondar(arquivo) {
  const { stdout } = await run('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', arquivo,
  ]);
  const info = JSON.parse(stdout);
  return {
    duracao: Number(info.format?.duration),
    temAudio: (info.streams ?? []).some((s) => s.codec_type === 'audio'),
    temVideo: (info.streams ?? []).some((s) => s.codec_type === 'video'),
  };
}

async function ffmpeg(...a) {
  await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a], { maxBuffer: 16 << 20 });
}

function titulo(arquivo) {
  const base = path.basename(arquivo, path.extname(arquivo)).replace(/-[0-9a-f]{8}$/, '');
  const limpo = base.replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim();
  return limpo ? Array.from(limpo).slice(0, 80).join('') : null;
}

async function preparar(origem, tmp) {
  const info = await sondar(origem);
  if (!info.temVideo) return { pular: 'sem vídeo' };
  if (!info.temAudio) return { pular: 'sem áudio' };
  if (!(info.duracao >= MIN_SEGUNDOS)) return { pular: 'curto demais' };

  const duracao = Math.min(info.duracao, MAX_SEGUNDOS);
  const video = path.join(tmp, 'video.mp4');
  const wa = path.join(tmp, 'wa.mp4');
  const capa = path.join(tmp, 'capa.jpg');

  await ffmpeg('-i', origem, '-t', String(duracao), '-vf', FILTRO, ...FLAGS_VIDEO, video);
  const separada = duracao > MAX_SEGUNDOS_WA;
  if (separada) {
    await ffmpeg('-i', origem, '-t', String(MAX_SEGUNDOS_WA), '-vf', FILTRO, ...FLAGS_VIDEO, wa);
  }
  await ffmpeg('-ss', String(Math.min(0.5, duracao / 2)), '-i', origem, '-frames:v', '1',
    '-vf', FILTRO.replace(',format=yuv420p', ''), '-q:v', '4', capa);

  const final = await sondar(video);
  for (const [arq, max] of [[video, MAX_VIDEO_BYTES], [capa, MAX_CAPA_BYTES], ...(separada ? [[wa, MAX_VIDEO_BYTES]] : [])]) {
    if ((await stat(arq)).size > max) return { pular: `${path.basename(arq)} pesado demais` };
  }
  return {
    video: await readFile(video),
    wa: separada ? await readFile(wa) : null,
    capa: await readFile(capa),
    duracao: Math.round(final.duracao * 100) / 100,
  };
}

async function publicar({ token, sql }, pronto, nome, origem) {
  const id = randomUUID();
  const opts = (tipo) => ({ access: 'public', contentType: tipo, token, addRandomSuffix: false, allowOverwrite: true });
  const enviados = [];
  try {
    const videoUrl = (await put(`stickers/${id}.mp4`, pronto.video, opts('video/mp4'))).url;
    enviados.push(videoUrl);
    let whatsappUrl = videoUrl;
    if (pronto.wa) {
      whatsappUrl = (await put(`stickers/${id}-wa.mp4`, pronto.wa, opts('video/mp4'))).url;
      enviados.push(whatsappUrl);
    }
    const thumbnailUrl = (await put(`stickers/${id}.jpg`, pronto.capa, opts('image/jpeg'))).url;
    enviados.push(thumbnailUrl);
    // ON CONFLICT cobre duas execuções ao mesmo tempo: o índice único decide quem fica.
    const inseridas = await sql`
      INSERT INTO stickers (id, title, "thumbnailUrl", "videoUrl", "whatsappUrl", duration, category, "sourceHash", "sourceUrl")
      VALUES (${id}, ${titulo(nome)}, ${thumbnailUrl}, ${videoUrl}, ${whatsappUrl}, ${pronto.duracao}, ${CATEGORIA},
              ${origem.hash}, ${origem.url})
      ON CONFLICT DO NOTHING
      RETURNING id
    `;
    if (inseridas.length === 0) {
      await Promise.all(enviados.map((u) => del(u, { token }).catch(() => {})));
      return null;
    }
    return id;
  } catch (e) {
    await Promise.all(enviados.map((u) => del(u, { token }).catch(() => {})));
    throw e;
  }
}

async function main() {
  if (!CATEGORIAS.includes(CATEGORIA)) {
    throw new Error(`Categoria inválida: ${CATEGORIA}. Use uma de: ${CATEGORIAS.join(', ')}`);
  }
  const conexao = carregarEnv();
  if (!DRY_RUN) await garantirColunas(conexao.sql);
  const publicados = await jaPublicados(conexao.sql);
  const manifesto = JSON.parse(await readFile(path.join(SAIDA, 'manifest.json'), 'utf8'));

  const videos = manifesto.arquivos.filter((a) => /^video\//.test(a.arquivo));
  const semVideo = manifesto.arquivos.length - videos.length;
  console.log(`${videos.length} vídeo(s) coletado(s); ${publicados.hashes.size} figurinha(s) importada(s) antes.`);
  if (semVideo) console.log(`${semVideo} arquivo(s) de imagem/áudio/pacote ficam de fora: a galeria só aceita vídeo com som.`);

  const resumo = { publicados: 0, repetidos: 0, pulados: 0, erros: 0 };
  let tentativas = 0;
  for (const item of videos) {
    if (tentativas >= LIMITE) break;
    const caminho = path.join(SAIDA, item.arquivo);
    const origem = {
      hash: createHash('sha256').update(await readFile(caminho)).digest('hex'),
      url: normalizarUrl(item.url),
    };
    if (publicados.hashes.has(origem.hash) || (origem.url && publicados.urls.has(origem.url))) {
      resumo.repetidos++;
      continue;
    }
    tentativas++;
    const tmp = await mkdtemp(path.join(tmpdir(), 'figsom-'));
    try {
      const pronto = await preparar(caminho, tmp);
      if (pronto.pular) {
        console.log(`  - ${item.arquivo}: ${pronto.pular}`);
        resumo.pulados++;
        continue;
      }
      // Marca já aqui: outro arquivo igual no mesmo lote vira repetido.
      publicados.hashes.add(origem.hash);
      if (origem.url) publicados.urls.add(origem.url);
      if (DRY_RUN) {
        console.log(`  ✓ ${item.arquivo}: ok (${pronto.duracao}s${pronto.wa ? ', versão WA separada' : ''})`);
        resumo.publicados++;
        continue;
      }
      const id = await publicar(conexao, pronto, item.arquivo, origem);
      if (!id) {
        resumo.repetidos++;
        continue;
      }
      console.log(`  ✓ ${item.arquivo} → ${id}`);
      resumo.publicados++;
    } catch (e) {
      publicados.hashes.delete(origem.hash); // falhou: tenta de novo amanhã
      if (origem.url) publicados.urls.delete(origem.url);
      console.warn(`  ! ${item.arquivo}: ${e.message}`);
      resumo.erros++;
    } finally {
      await rm(tmp, { recursive: true, force: true });
    }
  }
  console.log('\nResumo:', resumo);
  if (!DRY_RUN && resumo.publicados) {
    console.log('A galeria mostra as novas na próxima carga (ou depois do cache expirar).');
  }
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
