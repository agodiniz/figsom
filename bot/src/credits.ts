/**
 * Quem paga cada figurinha com som: com saldo, 1 crédito da conta do site cujo celular é este WhatsApp (sem selo);
 * sem saldo, a cota grátis do dia do número (com selo). Quem tem crédito não gasta a cota: as grátis do dia ficam
 * guardadas e voltam quando o saldo acaba. O saldo é a soma de credit_ledger (sql/007_credits.sql do site).
 * A cota fica em memória, como os outros limites: o bot não grava números. Quando o número é de uma conta,
 * a grátis usada também entra em credit_ledger (reason 'free', delta 0), para o site mostrar no extrato e a
 * cota não voltar inteira se o bot reiniciar.
 */
import { createHash, randomBytes } from 'node:crypto';
import { neon } from '@neondatabase/serverless';

/** Número do WhatsApp em dígitos, a partir do chat. Em chats @lid, o número vem em `alt` (key.remoteJidAlt). */
export function phoneFromJid(jid: string | null | undefined, alt?: string | null): string | undefined {
  for (const candidate of [jid, alt]) {
    if (candidate?.endsWith('@s.whatsapp.net')) {
      const digits = candidate.split('@')[0]!.split(':')[0]!;
      if (/^\d{8,15}$/.test(digits)) return digits;
    }
  }
  return undefined;
}

/**
 * Formas do mesmo celular. O site grava 55DDDNÚMERO com o 9; contas antigas do WhatsApp no Brasil ainda
 * chegam sem o 9 (55DD8XXXXXXX), e o contrário também acontece.
 */
export function phoneCandidates(digits: string): string[] {
  const out = new Set([digits]);
  if (digits.startsWith('55')) {
    if (digits.length === 12) out.add(`${digits.slice(0, 4)}9${digits.slice(4)}`);
    if (digits.length === 13 && digits[4] === '9') out.add(`${digits.slice(0, 4)}${digits.slice(5)}`);
  }
  return [...out];
}

/** Dia no fuso de Brasília, "2026-12-01". A cota grátis vira à meia-noite daqui. */
export function dayKey(now: Date, timeZone = 'America/Sao_Paulo'): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** Cota grátis do dia por pessoa. A compartilhada entre os números fica em shared-limits.ts. */
export interface Quota {
  readonly limit: number;
  /** Grátis que sobram hoje. `limit` troca a cota do dia (quem tem conta confirmada ganha extras). */
  left(key: string, limit?: number): Promise<number>;
  use(key: string): Promise<void>;
}

/** Figurinhas grátis por chat por dia, em memória. */
export class DailyQuota implements Quota {
  private day = '';
  private readonly used = new Map<string, number>();
  constructor(private readonly perDay: number) {}

  async left(key: string, limit = this.perDay, now = new Date()): Promise<number> {
    this.roll(now);
    return Math.max(0, limit - (this.used.get(key) ?? 0));
  }

  async use(key: string, now = new Date()): Promise<void> {
    this.roll(now);
    this.used.set(key, (this.used.get(key) ?? 0) + 1);
  }

  get limit(): number {
    return this.perDay;
  }

  private roll(now: Date): void {
    const today = dayKey(now);
    if (today !== this.day) {
      this.day = today;
      this.used.clear();
    }
  }
}

export type Account = {
  userId: string;
  balance: number;
  /** Grátis já usadas hoje por esta conta. */
  freeToday: number;
  /** Convites desta conta que viraram hoje (a pessoa convidada confirmou o WhatsApp e recebeu a 1ª figurinha). */
  invitesToday?: number;
};

/**
 * Grátis do dia. Todo WhatsApp tem `base`, mas sem conta só usa até `guest` delas: o resto só sai com a conta e o
 * WhatsApp confirmado. A conta ganha ainda `accountExtra`, e cada convite que virou hoje dá `perInvite` a mais, até
 * `inviteCap`. Precisa ser igual a lib/free-quota.ts do site.
 */
export type FreeRules = { base: number; accountExtra: number; perInvite: number; inviteCap: number; guest: number };

/** Quanto do extra de convite a conta tem hoje. */
export function inviteExtra(rules: FreeRules, invitesToday: number): number {
  return Math.min(rules.inviteCap, Math.max(0, invitesToday) * rules.perInvite);
}

/** Cota grátis do dia desta pessoa: a base, mais os extras quando há conta confirmada. */
export function dailyLimit(rules: FreeRules, account: Account | undefined): number {
  if (!account) return guestLimit(rules);
  return rules.base + rules.accountExtra + inviteExtra(rules, account.invitesToday ?? 0);
}

/** Grátis do dia sem conta: a base, até o teto de quem não tem conta. */
export function guestLimit(rules: FreeRules): number {
  return Math.max(0, Math.min(rules.base, rules.guest));
}

/** Grátis do dia de uma conta recém-confirmada, sem convites: a base inteira mais o extra da conta. */
export function accountLimit(rules: FreeRules): number {
  return rules.base + rules.accountExtra;
}

/** De onde sai a próxima grátis, pela ordem: a base do dia, o extra da conta, o extra de convite. */
export type FreeSource = 'base' | 'conta' | 'convite';

export function freeSource(rules: FreeRules, usedToday: number): FreeSource {
  if (usedToday < rules.base) return 'base';
  if (usedToday < rules.base + rules.accountExtra) return 'conta';
  return 'convite';
}

/** Celular brasileiro no formato do site (55DD9XXXXXXXX), ou undefined se não for um celular do Brasil. */
export function sitePhone(phone: string): string | undefined {
  return phoneCandidates(phone).find((candidate) => /^55[1-9][1-9]9\d{8}$/.test(candidate));
}

/** Token do link de um toque (/whatsapp/<token>): 16 bytes em base64url. O banco guarda só o hash, como o site. */
export function newLinkToken(): string {
  return randomBytes(16).toString('base64url');
}

export function hashLinkToken(token: string): string {
  return createHash('sha256').update(`figsom-whatsapp:${token}`).digest('hex');
}

/** Hash do WhatsApp para o convite: o mesmo número, com ou sem o 9, dá o mesmo hash. */
export function invitePhoneHash(phone: string): string {
  const canonical = phoneCandidates(phone).sort((a, b) => b.length - a.length)[0]!;
  return createHash('sha256').update(`figsom-convite:${canonical}`).digest('hex');
}

/** O que entra no extrato do site junto com o gasto: a figurinha da galeria e de onde veio o pedido. */
export type ChargeDetail = { stickerId?: string; note?: string };

/** Hash do código de confirmação do WhatsApp, igual ao do site (lib/phone-confirmation.ts). */
export function hashPhoneCode(code: string): string {
  return createHash('sha256').update(code.toUpperCase()).digest('hex');
}

/** Conta que confirmou este WhatsApp: nome e e-mail mascarado, para a resposta do bot. */
export type ConfirmedAccount = { userId: string; name: string; email: string };

/** "maria.silva@gmail.com" → "ma***@gmail.com". */
export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, 2)}***@${domain}`;
}

export type Wallet = {
  /**
   * Conta do site que confirmou este WhatsApp. Só número confirmado conta: o celular do cadastro não é
   * conferido, e qualquer um poderia cadastrar o número de outra pessoa.
   */
  find(phone: string): Promise<Account | undefined>;
  /**
   * Confirma o WhatsApp com o código gerado no site. Vale só se o celular da conta é este número. Se outra
   * conta já tinha o número confirmado, ela perde: quem manda do WhatsApp prova que o número é seu.
   */
  confirmPhone(phone: string, code: string): Promise<ConfirmedAccount | undefined>;
  /** Tira 1 crédito se o saldo der. Devolve o saldo depois, ou undefined se não havia crédito. */
  spend(userId: string, detail?: ChargeDetail): Promise<number | undefined>;
  /** Registra uma figurinha grátis no extrato da conta. Não mexe no saldo. */
  useFree(userId: string, detail?: ChargeDetail): Promise<void>;
  /**
   * A conta recebeu uma figurinha neste WhatsApp confirmado: se ela foi convidada e o convite ainda não virou, vira
   * agora. Devolve quem convidou, só na vez em que virou. O mesmo número não faz virar dois convites.
   */
  convertInvite(userId: string, phone: string): Promise<string | undefined>;
  /**
   * Link de um toque para este WhatsApp (sql/029_whatsapp_links.sql): abre o cadastro com o celular preenchido e
   * confirma o número sem código. Vale 30 minutos e uma vez. undefined para número que não é celular do Brasil.
   */
  createLink(phone: string): Promise<string | undefined>;
};

export function createWallet(databaseUrl: string): Wallet {
  const sql = neon(databaseUrl);
  return {
    async find(phone) {
      const rows = (await sql`
        SELECT u.id AS "userId", COALESCE(SUM(l.delta), 0)::int AS balance,
               COUNT(l.id) FILTER (
                 WHERE l.reason = 'free'
                   AND l."createdAt" >= date_trunc('day', NOW() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo'
               )::int AS "freeToday",
               (SELECT COUNT(*) FROM invites i
                WHERE i."inviterId" = u.id
                  AND i."convertedAt" >= date_trunc('day', NOW() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo'
               )::int AS "invitesToday"
        FROM "user" u
        LEFT JOIN credit_ledger l ON l."userId" = u.id
        WHERE u."phoneVerified" AND u.phone = ANY(${phoneCandidates(phone)})
        GROUP BY u.id, u."createdAt"
        ORDER BY balance DESC, u."createdAt" ASC
        LIMIT 1
      `) as Account[];
      return rows[0];
    },
    async confirmPhone(phone, code) {
      const candidates = phoneCandidates(phone);
      const hash = hashPhoneCode(code);
      const [, confirmed] = await sql.transaction([
        sql`
          UPDATE "user" SET "phoneVerified" = FALSE, "updatedAt" = NOW()
          WHERE "phoneVerified" AND phone = ANY(${candidates})
            AND id NOT IN (
              SELECT c."userId" FROM phone_confirmations c JOIN "user" u ON u.id = c."userId"
              WHERE c."codeHash" = ${hash} AND c."expiresAt" > NOW() AND u.phone = ANY(${candidates})
            )
            AND EXISTS (
              SELECT 1 FROM phone_confirmations c JOIN "user" u ON u.id = c."userId"
              WHERE c."codeHash" = ${hash} AND c."expiresAt" > NOW() AND u.phone = ANY(${candidates})
            )
        `,
        sql`
          UPDATE "user" u SET "phoneVerified" = TRUE, "updatedAt" = NOW()
          FROM phone_confirmations c
          WHERE c."codeHash" = ${hash} AND c."expiresAt" > NOW() AND u.id = c."userId" AND u.phone = ANY(${candidates})
          RETURNING u.id AS "userId", u.name, u.email
        `,
        sql`
          DELETE FROM phone_confirmations c USING "user" u
          WHERE c."codeHash" = ${hash} AND u.id = c."userId" AND u."phoneVerified"
        `,
      ]);
      const row = (confirmed as ConfirmedAccount[])[0];
      return row ? { userId: row.userId, name: row.name, email: maskEmail(row.email) } : undefined;
    },
    async spend(userId, detail = {}) {
      const stickerId = detail.stickerId ?? null;
      const note = detail.note?.slice(0, 120) ?? null;
      // O bot atende um pedido por vez (JobQueue), então conferir e lançar na mesma instrução basta.
      const rows = (await sql`
        WITH current AS (
          SELECT COALESCE(SUM(delta), 0)::int AS balance FROM credit_ledger WHERE "userId" = ${userId}
        ), spent AS (
          INSERT INTO credit_ledger ("userId", delta, reason, "stickerId", note)
          SELECT ${userId}, -1, 'sticker', (SELECT id FROM stickers WHERE id = ${stickerId}), ${note}
          FROM current WHERE balance >= 1
          RETURNING id
        )
        SELECT (SELECT balance FROM current) - (SELECT count(*) FROM spent)::int AS balance,
               (SELECT count(*) FROM spent)::int AS spent
      `) as { balance: number; spent: number }[];
      const row = rows[0];
      return row && row.spent > 0 ? row.balance : undefined;
    },
    async createLink(phone) {
      const canonical = sitePhone(phone);
      if (!canonical) return undefined;
      const token = newLinkToken();
      await sql.transaction([
        sql`DELETE FROM whatsapp_links WHERE "expiresAt" < NOW() - INTERVAL '1 day'`,
        sql`
          INSERT INTO whatsapp_links ("tokenHash", phone, "expiresAt")
          VALUES (${hashLinkToken(token)}, ${canonical}, NOW() + INTERVAL '30 minutes')
        `,
      ]);
      return token;
    },
    async convertInvite(userId, phone) {
      const hash = invitePhoneHash(phone);
      const rows = (await sql`
        UPDATE invites SET "convertedAt" = NOW(), "phoneHash" = ${hash}
        WHERE "inviteeId" = ${userId} AND "convertedAt" IS NULL
          AND NOT EXISTS (SELECT 1 FROM invites WHERE "phoneHash" = ${hash})
        RETURNING "inviterId"
      `) as { inviterId: string }[];
      return rows[0]?.inviterId;
    },
    async useFree(userId, detail = {}) {
      const stickerId = detail.stickerId ?? null;
      const note = detail.note?.slice(0, 120) ?? null;
      await sql`
        INSERT INTO credit_ledger ("userId", delta, reason, "stickerId", note)
        VALUES (${userId}, 0, 'free', (SELECT id FROM stickers WHERE id = ${stickerId}), ${note})
      `;
    },
  };
}

/** Como uma figurinha vai ser paga. Decidido antes de converter; cobrado só depois de enviar com som. */
export type Payer =
  | { kind: 'free'; left: number; account?: Account; source: FreeSource }
  | { kind: 'credit'; account: Account }
  | { kind: 'none'; hasAccount: boolean; account?: Account };

/** Selo do site na figurinha: só a paga com crédito sai sem. A grátis sempre leva o selo. */
export function needsWatermark(payer: Payer): boolean {
  return payer.kind !== 'credit';
}

export class Billing {
  private readonly rules: FreeRules;
  constructor(
    private readonly quota: Quota,
    private readonly wallet: Wallet,
    private readonly onError: (message: string) => void = () => undefined,
    rules: Partial<FreeRules> = {},
  ) {
    const base = rules.base ?? quota.limit;
    this.rules = { base, accountExtra: 0, perInvite: 0, inviteCap: 0, guest: base, ...rules };
  }

  get freeRules(): FreeRules {
    return this.rules;
  }

  /**
   * Grátis que a conta liberaria hoje para quem ainda não tem: o que falta da cota de uma conta, descontado o que este
   * WhatsApp já usou hoje sem conta. 0 quando a conta não muda nada.
   */
  async unlockable(chat: string): Promise<number> {
    const withAccount = accountLimit(this.rules);
    if (withAccount <= guestLimit(this.rules)) return 0;
    return this.quota.left(chat, withAccount);
  }

  /** Quantas figurinhas com som este chat ainda pode receber agora (cota + saldo). */
  async available(chat: string, phone: string | undefined): Promise<{ total: number; hasAccount: boolean }> {
    const account = await this.account(phone);
    const free = await this.freeLeft(chat, account);
    return { total: free + Math.max(0, account?.balance ?? 0), hasAccount: !!account };
  }

  async payer(chat: string, phone: string | undefined): Promise<Payer> {
    const account = await this.account(phone);
    // Crédito primeiro: quem pagou recebe sem selo e não queima as grátis do dia.
    if (account && account.balance > 0) return { kind: 'credit', account };
    const left = await this.freeLeft(chat, account);
    if (left > 0) {
      const source = freeSource(this.rules, dailyLimit(this.rules, account) - left);
      return account ? { kind: 'free', left, account, source } : { kind: 'free', left, source };
    }
    return account ? { kind: 'none', hasAccount: true, account } : { kind: 'none', hasAccount: false };
  }

  /** Cobra a figurinha já entregue com som. Devolve o que sobrou, para avisar a pessoa. */
  async charge(chat: string, payer: Payer, detail?: ChargeDetail): Promise<{ freeLeft?: number; balance?: number }> {
    if (payer.kind === 'free') {
      await this.quota.use(chat);
      if (payer.account) {
        payer.account.freeToday++;
        try {
          await this.wallet.useFree(payer.account.userId, detail);
        } catch (error) {
          this.onError(`Não consegui registrar a grátis: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      return { freeLeft: await this.freeLeft(chat, payer.account) };
    }
    if (payer.kind === 'credit') {
      try {
        const balance = await this.wallet.spend(payer.account.userId, detail);
        if (balance !== undefined) payer.account.balance = balance;
        return { balance: balance ?? 0 };
      } catch (error) {
        // A figurinha já foi entregue: sem banco, ela sai de graça em vez de travar o atendimento.
        this.onError(`Não consegui descontar o crédito: ${error instanceof Error ? error.message : String(error)}`);
        return {};
      }
    }
    return {};
  }

  /**
   * Grátis que sobram hoje: a cota do chat com os extras da conta, limitada pelo que a conta já usou (de outro chat ou
   * antes de reiniciar).
   */
  private async freeLeft(chat: string, account: Account | undefined): Promise<number> {
    const limit = dailyLimit(this.rules, account);
    const left = await this.quota.left(chat, limit);
    return account ? Math.min(left, Math.max(0, limit - account.freeToday)) : left;
  }

  private async account(phone: string | undefined): Promise<Account | undefined> {
    if (!phone) return undefined;
    try {
      return await this.wallet.find(phone);
    } catch (error) {
      this.onError(`Não consegui ler o saldo: ${error instanceof Error ? error.message : String(error)}`);
      return undefined;
    }
  }
}
