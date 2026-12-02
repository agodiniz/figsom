/**
 * Sinal de vida para o site (tabela bot_status, sql/013_bot_status.sql). Enquanto a conexão com o WhatsApp está
 * aberta, grava a hora a cada minuto. Parou de gravar, o site avisa as pessoas que o número está fora do ar.
 */
import { neon } from '@neondatabase/serverless';

const BEAT_MS = 60_000;

export class Heartbeat {
  private timer: NodeJS.Timeout | undefined;
  constructor(
    private readonly write: () => Promise<unknown>,
    private readonly onError: (message: string) => void,
    private readonly everyMs = BEAT_MS,
  ) {}

  start(): void {
    this.stop();
    this.timer = setInterval(() => void this.beat(), this.everyMs);
    void this.beat();
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  private async beat(): Promise<void> {
    try {
      await this.write();
    } catch (error) {
      this.onError(`Sinal de vida falhou: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

export function createHeartbeat(databaseUrl: string, onError: (message: string) => void): Heartbeat {
  const sql = neon(databaseUrl);
  return new Heartbeat(
    () => sql`INSERT INTO bot_status (id, "seenAt") VALUES (1, NOW()) ON CONFLICT (id) DO UPDATE SET "seenAt" = NOW()`,
    onError,
  );
}
