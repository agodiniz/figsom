/**
 * Vídeo (MP4 do Figurinhas com áudio ou baixado de um link) → WebP animado 512×512 + Ogg/Opus, até 5 s.
 *
 * Parâmetros de codificação baseados em src/convert.ts de
 * https://github.com/coelhobugado/whatsapp-figurinhas-com-som (MIT, ver bot/NOTICE.md).
 */
import { readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ConversionError, ffmpeg, probe, withTempDir } from './ffmpeg.ts';
import { addStickerMetadata, inspectWebp, type StickerMetadata } from './webp.ts';

export const STICKER_SIZE = 512;
/** Limite do WhatsApp para figurinha animada. */
export const MAX_ANIMATED_BYTES = 500_000;
/** O WhatsApp guarda até 5 s do som de uma figurinha feita de vídeo. */
export const MAX_SECONDS = 5;
export const MAX_AUDIO_BYTES = 256_000;
const METADATA_RESERVE = 2_000;
const SILENCE_DB = -50;

/** Degraus do melhor para o mais leve: [quadros/s, qualidade WebP, resolução de trabalho]. */
export const LADDER: readonly (readonly [number, number, number])[] = [
  [15, 60, 512],
  [12, 50, 512],
  [10, 45, 448],
  [10, 35, 384],
  [8, 30, 320],
  [6, 25, 256],
  [5, 20, 192],
];

export type ConvertedSticker = {
  sticker: Buffer;
  durationMs: number;
  /** Ogg/Opus. Ausente quando o vídeo não tem som audível. */
  audio?: Buffer;
  /** Por que saiu sem som. */
  silentReason?: 'sem-audio' | 'mudo' | 'falhou';
};

/** Filtro de um degrau. Abaixo de 512 reduz e amplia de volta: o arquivo fica menor, a figurinha não. */
export function stepFilter([fps, , detail]: readonly [number, number, number], pixelFormat = true): string {
  const S = STICKER_SIZE;
  const steps = [
    `fps=${fps}`,
    `scale=${S}:${S}:force_original_aspect_ratio=increase:flags=lanczos`,
    `crop=${S}:${S}`,
    'setsar=1',
  ];
  if (detail < S) steps.push(`scale=${detail}:${detail}:flags=area`, `scale=${S}:${S}:flags=bicubic`);
  if (pixelFormat) steps.push('format=yuv420p');
  return steps.join(',');
}

const seekArgs = (start: number) => (start > 0 ? ['-ss', start.toFixed(3)] : []);

export function audioArgs(source: string, seconds: number, output: string, start = 0): string[] {
  const fadeOut = Math.max(0, seconds - 0.12).toFixed(3);
  return [
    '-loglevel', 'info', ...seekArgs(start), '-t', seconds.toFixed(3), '-i', source,
    '-map', '0:a:0', '-vn', '-sn', '-dn', '-ac', '1', '-ar', '48000',
    '-af', `afade=t=in:d=0.02,afade=t=out:st=${fadeOut}:d=0.12,volumedetect`,
    '-c:a', 'libopus', '-b:a', '64k', '-application', 'audio', '-map_metadata', '-1', '-f', 'ogg', output,
  ];
}

/**
 * `watermark`: PNG 512×512 transparente (assets/selo.png) aplicado por cima. Entra depois da redução dos degraus
 * mais leves, para o selo não sair borrado.
 */
export function webpArgs(
  source: string, seconds: number, step: readonly [number, number, number], output: string, start = 0, watermark?: string,
): string[] {
  const video = watermark
    ? ['-i', watermark, '-filter_complex', `[0:v]${stepFilter(step, false)}[v];[v][1:v]overlay=0:0:format=auto,format=yuv420p[out]`, '-map', '[out]']
    : ['-vf', stepFilter(step)];
  return [
    '-loglevel', 'error', ...seekArgs(start), '-t', seconds.toFixed(3), '-i', source, ...video, '-an',
    '-c:v', 'libwebp_anim', '-lossless', '0', '-quality', String(step[1]), '-compression_level', '4',
    '-loop', '0', '-f', 'webp', output,
  ];
}

async function extractAudio(source: string, seconds: number, output: string, start: number): Promise<{ audio: Buffer; silent: boolean }> {
  const { stderr } = await ffmpeg(audioArgs(source, seconds, output, start), 60_000);
  const audio = await readFile(output);
  if (!audio.length) throw new ConversionError('O áudio saiu vazio.');
  if (audio.length > MAX_AUDIO_BYTES) throw new ConversionError('O áudio ficou grande demais.');
  const raw = /max_volume:\s*(-?[\d.]+|-inf) dB/.exec(stderr)?.[1];
  const maxVolume = raw === '-inf' ? -Infinity : Number(raw);
  return { audio, silent: raw !== undefined && maxVolume <= SILENCE_DB };
}

/**
 * `start`: segundo do vídeo onde a figurinha começa (para vídeos vindos de link).
 * `watermark`: caminho do selo, para quem não tem crédito (ver `needsWatermark` em credits.ts).
 */
export type ConvertOptions = { start?: number; watermark?: string };

export async function convertSticker(
  input: Buffer, meta: StickerMetadata, { start = 0, watermark }: ConvertOptions = {},
): Promise<ConvertedSticker> {
  if (!input.length) throw new ConversionError('O arquivo da figurinha veio vazio.');
  return withTempDir(async (dir) => {
    const source = join(dir, 'entrada.mp4');
    await writeFile(source, input);
    const info = await probe(source);
    if (!info.hasVideo) throw new ConversionError('Não encontrei vídeo na figurinha.');
    if (info.durationSec !== undefined && start >= info.durationSec)
      throw new ConversionError(`O vídeo tem só ${Math.floor(info.durationSec)} s, então não dá para começar no ${Math.floor(start)} s.`);
    const seconds = Math.min(MAX_SECONDS, (info.durationSec ?? start + MAX_SECONDS) - start);
    if (seconds < 0.2) throw new ConversionError('A figurinha é curta demais.');

    const audioTask = info.hasAudio
      ? extractAudio(source, seconds, join(dir, 'som.ogg'), start).then(
          (result) => ({ ...result, failed: false }),
          () => ({ audio: undefined, silent: false, failed: true }),
        )
      : Promise.resolve(undefined);

    const limit = MAX_ANIMATED_BYTES - METADATA_RESERVE;
    let sticker: Buffer | undefined;
    for (let i = 0; i < LADDER.length && !sticker; i++) {
      const output = join(dir, `figurinha-${i}.webp`);
      await ffmpeg(webpArgs(source, seconds, LADDER[i]!, output, start, watermark), 120_000);
      if ((await stat(output)).size <= limit) sticker = addStickerMetadata(await readFile(output), meta);
    }
    if (!sticker) throw new ConversionError('Não consegui deixar a figurinha abaixo de 500 KB.');

    const webp = inspectWebp(sticker);
    if (!webp.animated || webp.frames < 2) throw new ConversionError('A figurinha ficou parada demais para animar.');
    if (webp.width !== STICKER_SIZE || webp.height !== STICKER_SIZE)
      throw new ConversionError(`A figurinha saiu com ${webp.width}×${webp.height}.`);

    const audio = await audioTask;
    if (!audio) return { sticker, durationMs: webp.durationMs, silentReason: 'sem-audio' };
    if (audio.failed || !audio.audio) return { sticker, durationMs: webp.durationMs, silentReason: 'falhou' };
    if (audio.silent) return { sticker, durationMs: webp.durationMs, silentReason: 'mudo' };
    return { sticker, durationMs: webp.durationMs, audio: audio.audio };
  });
}
