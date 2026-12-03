/**
 * Sinal de vida para o site (tabela bot_numbers, sql/020 e 021). Enquanto a conexão com o WhatsApp está aberta, grava
 * o número do bot, a prioridade, se as respostas estão chegando (send-health.ts) e a hora, a cada minuto. O site manda
 * as pessoas para o número no ar e saudável de menor prioridade; se nenhum gravar, avisa que o WhatsApp está fora do
 * ar. Também grava bot_status (013), que as versões antigas do site leem, só enquanto o número está saudável.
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

  /** Grava agora, sem esperar o próximo minuto (o número ficou saudável ou deixou de ficar). */
  now(): void {
    if (this.timer) void this.beat();
  }

  private async beat(): Promise<void> {
    try {
      await this.write();
    } catch (error) {
      this.onError(`Sinal de vida falhou: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

/** Número do bot (só dígitos) a partir do id do Baileys, como "5511999999999:12@s.whatsapp.net". */
export function botNumberFromId(id: string | null | undefined): string | null {
  const digits = (id ?? '').split('@')[0]!.split(':')[0]!;
  return /^\d{10,15}$/.test(digits) ? digits : null;
}

/** BOT_PRIORITY: 0 é o principal, 1 o reserva. Valor inválido vira 0. */
export function parsePriority(value: string | undefined): number {
  const n = Number(value ?? 0);
  return Number.isInteger(n) && n >= 0 && n <= 100 ? n : 0;
}

export function createHeartbeat(
  databaseUrl: string,
  self: () => string | null,
  priority: number,
  healthy: () => boolean,
  onError: (message: string) => void,
): Heartbeat {
  const sql = neon(databaseUrl);
  return new Heartbeat(async () => {
    const ok = healthy();
    // bot_status primeiro: se sql/020 ainda não foi aplicado, o site antigo continua vendo o bot no ar.
    if (ok) await sql`INSERT INTO bot_status (id, "seenAt") VALUES (1, NOW()) ON CONFLICT (id) DO UPDATE SET "seenAt" = NOW()`;
    const number = self();
    if (!number) throw new Error('número do bot desconhecido');
    await sql`
      INSERT INTO bot_numbers (number, priority, healthy, "seenAt") VALUES (${number}, ${priority}, ${ok}, NOW())
      ON CONFLICT (number) DO UPDATE SET priority = EXCLUDED.priority, healthy = EXCLUDED.healthy, "seenAt" = NOW()
    `;
  }, onError);
}
