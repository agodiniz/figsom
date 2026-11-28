import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Erro com mensagem pronta para mostrar ao usuário. */
export class ConversionError extends Error {}

/** Falha interna de uma ferramenta. A mensagem é técnica, só para o log. */
export class ToolError extends Error {}

const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const FFPROBE = process.env.FFPROBE_PATH || 'ffprobe';

export type RunResult = { stdout: string; stderr: string };

/** Roda um executável sem shell, com tempo limite. */
export function run(file: string, args: string[], timeoutMs = 60_000): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    execFile(
      file,
      args,
      { timeout: timeoutMs, killSignal: 'SIGKILL', maxBuffer: 4 * 1024 * 1024, windowsHide: true },
      (error, stdout, stderr) => {
        if (!error) {
          resolve({ stdout, stderr });
          return;
        }
        const code = (error as NodeJS.ErrnoException).code;
        if (code === 'ENOENT') reject(new ToolError(`"${file}" não foi encontrado. Instale o FFmpeg.`));
        else if ((error as { killed?: boolean }).killed) reject(new ToolError(`${file} passou do tempo limite.`));
        else reject(new ToolError(`${file} falhou: ${String(stderr || error.message).trim().slice(-500)}`));
      },
    );
  });
}

export const ffmpeg = (args: string[], timeoutMs?: number) =>
  run(FFMPEG, ['-hide_banner', '-nostdin', '-y', ...args], timeoutMs);

/** Cria uma pasta temporária, entrega para `work` e apaga tudo no final. */
export async function withTempDir<T>(work: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), 'figsom-bot-'));
  try {
    return await work(dir);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}

export type MediaInfo = { hasVideo: boolean; hasAudio: boolean; durationSec?: number };

export async function probe(path: string): Promise<MediaInfo> {
  let out: string;
  try {
    out = (
      await run(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', path], 20_000)
    ).stdout;
  } catch (error) {
    if (error instanceof ToolError && /não foi encontrado/.test(error.message)) throw error;
    throw new ConversionError('Não consegui ler o arquivo da figurinha.');
  }
  const data = JSON.parse(out) as { streams?: { codec_type?: string }[]; format?: { duration?: string } };
  const duration = Number(data.format?.duration);
  return {
    hasVideo: !!data.streams?.some((s) => s.codec_type === 'video'),
    hasAudio: !!data.streams?.some((s) => s.codec_type === 'audio'),
    durationSec: Number.isFinite(duration) && duration > 0 ? duration : undefined,
  };
}

/** Confere se o FFmpeg instalado tem os encoders necessários. Lista vazia = tudo certo. */
export async function checkTools(): Promise<string[]> {
  const problems: string[] = [];
  try {
    const { stdout } = await run(FFMPEG, ['-hide_banner', '-encoders'], 20_000);
    for (const encoder of ['libwebp_anim', 'libopus'])
      if (!new RegExp(`\\s${encoder}\\s`).test(stdout)) problems.push(`O FFmpeg não tem o encoder "${encoder}".`);
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
  }
  try {
    await run(FFPROBE, ['-version'], 20_000);
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
  }
  return problems;
}
