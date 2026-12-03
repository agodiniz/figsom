/**
 * Detecta número bloqueado ou restrito que continua conectado: o WhatsApp aceita a conexão, mas as respostas do bot
 * não chegam a quem pediu (ou o envio dá erro). Quem pediu acabou de escrever, então está com o WhatsApp aberto e o
 * celular dele confirma a entrega (dois tiques) em segundos.
 *
 * Cada conversa conta uma vez, pelo resultado mais recente. Quando as últimas `strikes` conversas seguidas ficam sem
 * entrega, o número passa a não saudável: o sinal de vida grava healthy = false e o site manda as pessoas para o
 * reserva. Se o WhatsApp avisa que a conta está restrita, sai na hora. Depois de `retryMs`, o número volta em teste:
 * a próxima entrega confirma, e uma nova falha tira de novo.
 */

export type SendHealthOptions = {
  /** Conversas seguidas sem entrega para considerar o número bloqueado. */
  strikes?: number;
  /** Tempo para a entrega ser confirmada. */
  ackMs?: number;
  /** Tempo fora antes de testar o número de novo. */
  retryMs?: number;
  onChange?: (healthy: boolean, reason: string) => void;
  now?: () => number;
};

export class SendHealth {
  private readonly strikes: number;
  private readonly ackMs: number;
  private readonly retryMs: number;
  private readonly onChange: (healthy: boolean, reason: string) => void;
  private readonly now: () => number;
  private readonly pending = new Map<string, { chat: string; timer: NodeJS.Timeout }>();
  /** Último resultado por conversa, da mais antiga para a mais recente. */
  private readonly outcomes = new Map<string, boolean>();
  private downSince: number | undefined;
  private probation = false;

  constructor(options: SendHealthOptions = {}) {
    this.strikes = options.strikes ?? 3;
    this.ackMs = options.ackMs ?? 3 * 60_000;
    this.retryMs = options.retryMs ?? 30 * 60_000;
    this.onChange = options.onChange ?? (() => undefined);
    this.now = options.now ?? Date.now;
  }

  /** Mensagem aceita pelo servidor do WhatsApp; espera a entrega. */
  sent(id: string | null | undefined, chat: string): void {
    if (!id || this.pending.has(id)) return;
    const timer = setTimeout(() => {
      this.pending.delete(id);
      this.record(chat, false, 'respostas sem entrega');
    }, this.ackMs);
    timer.unref?.();
    this.pending.set(id, { chat, timer });
  }

  /** Recibo de entrega (ou leitura) de uma mensagem do bot. */
  delivered(id: string | null | undefined): void {
    const entry = id ? this.pending.get(id) : undefined;
    if (!entry) return;
    clearTimeout(entry.timer);
    this.pending.delete(id!);
    this.record(entry.chat, true, 'entrega confirmada');
  }

  /** O envio deu erro. */
  failed(chat: string): void {
    this.record(chat, false, 'envios com erro');
  }

  /**
   * O servidor recusou uma mensagem já enviada. `restricted`: o WhatsApp disse que a conta está restrita; aí o
   * número sai na hora, sem esperar outras conversas.
   */
  rejected(id: string | null | undefined, restricted: boolean): void {
    const entry = id ? this.pending.get(id) : undefined;
    if (entry) {
      clearTimeout(entry.timer);
      this.pending.delete(id!);
    }
    if (restricted) {
      this.probation = true;
      this.record(entry?.chat ?? `recusa:${id}`, false, 'conta restrita pelo WhatsApp');
      return;
    }
    if (entry) this.record(entry.chat, false, 'envios recusados pelo servidor');
  }

  healthy(): boolean {
    if (this.downSince === undefined) return true;
    if (this.now() - this.downSince < this.retryMs) return false;
    this.downSince = undefined;
    this.probation = true;
    this.outcomes.clear();
    this.onChange(true, 'testando o número de novo');
    return true;
  }

  stop(): void {
    for (const { timer } of this.pending.values()) clearTimeout(timer);
    this.pending.clear();
  }

  private record(chat: string, ok: boolean, reason: string): void {
    this.outcomes.delete(chat);
    this.outcomes.set(chat, ok);
    while (this.outcomes.size > this.strikes) this.outcomes.delete(this.outcomes.keys().next().value!);

    if (ok) {
      this.probation = false;
      if (this.downSince !== undefined) {
        this.downSince = undefined;
        this.onChange(true, reason);
      }
      return;
    }
    if (this.downSince !== undefined) return;
    const recent = [...this.outcomes.values()];
    const tripped = recent.length >= this.strikes && recent.every((value) => !value);
    if (!this.probation && !tripped) return;
    const why = this.probation ? reason : `${this.strikes} conversas seguidas com ${reason}`;
    this.probation = false;
    this.downSince = this.now();
    this.onChange(false, why);
  }
}
