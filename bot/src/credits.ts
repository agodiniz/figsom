/**
 * Quem paga cada envio, nesta ordem: o Plano Ilimitado (até o uso justo do dia), 1 crédito antigo da conta, a cota
 * grátis do dia. Conta é a do site cujo celular é este WhatsApp, confirmado; só quem não tem conta recebe o selo.
 * O saldo é a soma de credit_ledger (sql/007_credits.sql do site). Cada envio grátis ou do plano de uma conta entra em
 * credit_ledger (reason 'free', delta 0), para o site mostrar no extrato e a cota não voltar se o bot reiniciar.
 */
import { createHash, randomBytes } from 'node:crypto';
import { neon } from '@neondatabase/serverless';
import type { AppConfig } from './app-config.ts';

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

/** Envios do dia por pessoa. A contagem compartilhada entre os números fica em shared-limits.ts. */
export interface Quota {
  /** Quantos sobram hoje de `limit`. */
  left(key: string, limit: number): Promise<number>;
  use(key: string): Promise<void>;
}

/** Envios por chat por dia, em memória. */
export class DailyQuota implements Quota {
  private day = '';
  private readonly used = new Map<string, number>();

  async left(key: string, limit: number, now = new Date()): Promise<number> {
    this.roll(now);
    return Math.max(0, limit - (this.used.get(key) ?? 0));
  }

  async use(key: string, now = new Date()): Promise<void> {
    this.roll(now);
    this.used.set(key, (this.used.get(key) ?? 0) + 1);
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
  /** Envios grátis ou do plano já usados hoje por esta conta. */
  freeToday: number;
  /** Plano Ilimitado valendo agora. */
  plan: boolean;
};

/** Envios grátis do dia desta pessoa, com ou sem conta confirmada. */
export function dailyLimit(config: AppConfig, account: Account | undefined): number {
  return account ? config.envios.comConta : config.envios.semConta;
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
export type ConfirmedAccount = { userId: string; name: string; email: string; inviterId?: string };

/** "maria.silva@gmail.com" → "ma***@gmail.com". */
export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  // E-mail reservado das contas criadas pelo WhatsApp (lib/whatsapp-entry.ts no site): não se mostra.
  if (domain === 'whatsapp.invalid') return '';
  return `${local.slice(0, 2)}***@${domain}`;
}

/** Resposta a um código de entrada: o token do link de um toque, ou por que não saiu. */
export type LoginStart = { status: 'ok'; token: string } | { status: 'mismatch' } | { status: 'expired' };

/** `days`: dias de calendário (Brasília) até o vencimento; `over`: já venceu. */
export type ExpiringPlan = { userId: string; phone: string; option: string; date: string; days: number; over: boolean };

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
  /**
   * Código "ENTRAR-" do site (sql/041_cadastro_whatsapp.sql). Só sai link quando quem mandou é o número digitado no
   * site. Não confirma nada: a conta só nasce ou abre no toque do link.
   */
  startLogin(phone: string, code: string): Promise<LoginStart>;
  /** Tira 1 crédito se o saldo der. Devolve o saldo depois, ou undefined se não havia crédito. */
  spend(userId: string, detail?: ChargeDetail): Promise<number | undefined>;
  /** Registra uma figurinha grátis no extrato da conta. Não mexe no saldo. */
  useFree(userId: string, detail?: ChargeDetail): Promise<void>;
  /** Créditos que a conta já comprou, para o evento creditos_esgotados. */
  purchased(userId: string): Promise<number>;
  /** Planos que vencem em até 3 dias ou venceram há menos de 2, de contas com o WhatsApp confirmado. */
  expiring(): Promise<ExpiringPlan[]>;
  /**
   * Link de um toque para este WhatsApp (sql/029_whatsapp_links.sql): abre o cadastro com o celular preenchido e
   * confirma o número sem código. Vale 30 minutos e uma vez. undefined para número que não é celular do Brasil.
   */
  createLink(phone: string): Promise<string | undefined>;
};

export function createWallet(databaseUrl: string, readConfig: () => Promise<AppConfig>): Wallet {
  const sql = neon(databaseUrl);
  return {
    async find(phone) {
      const rows = (await sql`
        SELECT u.id AS "userId", COALESCE(SUM(l.delta), 0)::int AS balance,
               COUNT(l.id) FILTER (
                 WHERE l.reason = 'free'
                   AND l."createdAt" >= date_trunc('day', NOW() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo'
               )::int AS "freeToday",
               COALESCE(u.plano_ativo_ate > NOW(), FALSE) AS plan
        FROM "user" u
        LEFT JOIN credit_ledger l ON l."userId" = u.id
        WHERE u."phoneVerified" AND u.phone = ANY(${phoneCandidates(phone)})
        GROUP BY u.id, u."createdAt", u.plano_ativo_ate
        ORDER BY plan DESC, balance DESC, u."createdAt" ASC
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
      if (!row) return undefined;
      // O convite vale agora. Se falhar, a confirmação continua valendo.
      let inviterId: string | undefined;
      try {
        const { convite } = await readConfig();
        const rows = (await sql`
          SELECT figsom_phone_confirmed(${row.userId}, ${convite.creditos}, ${convite.teto}) AS "inviterId"
        `) as { inviterId: string | null }[];
        inviterId = rows[0]?.inviterId ?? undefined;
      } catch (error) {
        console.error('Não consegui conferir o convite:', error instanceof Error ? error.message : String(error));
      }
      return { userId: row.userId, name: row.name, email: maskEmail(row.email), inviterId };
    },
    async startLogin(phone, code) {
      const hash = hashPhoneCode(code);
      const rows = (await sql`
        SELECT phone FROM login_requests
        WHERE "codeHash" = ${hash} AND "usedAt" IS NULL AND "expiresAt" > NOW()
      `) as { phone: string }[];
      const typed = rows[0]?.phone;
      if (!typed) return { status: 'expired' };
      if (!phoneCandidates(phone).includes(typed)) {
        await sql`UPDATE login_requests SET "botState" = 'numero_diferente' WHERE "codeHash" = ${hash}`;
        return { status: 'mismatch' };
      }
      const token = newLinkToken();
      await sql.transaction([
        sql`DELETE FROM whatsapp_links WHERE "expiresAt" < NOW() - INTERVAL '1 day'`,
        sql`
          INSERT INTO whatsapp_links ("tokenHash", phone, "expiresAt", "loginRequest")
          VALUES (${hashLinkToken(token)}, ${typed}, NOW() + INTERVAL '30 minutes', ${hash})
        `,
        sql`UPDATE login_requests SET "botState" = 'enviado' WHERE "codeHash" = ${hash}`,
      ]);
      return { status: 'ok', token };
    },
    async spend(userId, detail = {}) {
      const stickerId = detail.stickerId ?? null;
      const note = detail.note?.slice(0, 120) ?? null;
      // A trava por conta impede que os dois números do bot gastem o mesmo crédito ao mesmo tempo.
      const [, result] = await sql.transaction([
        sql`SELECT pg_advisory_xact_lock(hashtextextended(${`figsom-saldo:${userId}`}, 0))`,
        sql`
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
        `,
      ]);
      const row = (result as { balance: number; spent: number }[])[0];
      return row && row.spent > 0 ? row.balance : undefined;
    },
    async purchased(userId) {
      const rows = (await sql`
        SELECT COALESCE(SUM(delta), 0)::int AS n FROM credit_ledger WHERE "userId" = ${userId} AND reason = 'purchase'
      `) as { n: number }[];
      return rows[0]?.n ?? 0;
    },
    async expiring() {
      return (await sql`
        SELECT id AS "userId", phone, plano_opcao AS option,
               to_char(plano_ativo_ate AT TIME ZONE 'America/Sao_Paulo', 'DD/MM') AS date,
               (plano_ativo_ate AT TIME ZONE 'America/Sao_Paulo')::date - (NOW() AT TIME ZONE 'America/Sao_Paulo')::date AS days,
               plano_ativo_ate <= NOW() AS over
        FROM "user"
        WHERE "phoneVerified" AND phone IS NOT NULL
          AND plano_ativo_ate > NOW() - INTERVAL '2 days' AND plano_ativo_ate < NOW() + INTERVAL '4 days'
        ORDER BY plano_ativo_ate
        LIMIT 5000
      `) as ExpiringPlan[];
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

/** Como um envio vai ser pago. Decidido antes de converter; cobrado só depois de enviar com som. */
export type Payer =
  | { kind: 'plan'; account: Account }
  | { kind: 'credit'; account: Account }
  | { kind: 'free'; left: number; account?: Account }
  /** `used`: envios de hoje. `fairUse`: tem plano e chegou ao limite de uso justo. */
  | { kind: 'none'; hasAccount: boolean; used: number; fairUse?: boolean; account?: Account };

/** Marca d'água na figurinha: todo envio grátis leva. Sai sem marca só o que é pago com crédito (ou o plano antigo). */
export function needsWatermark(payer: Payer): boolean {
  return payer.kind !== 'credit' && payer.kind !== 'plan';
}

export class Billing {
  constructor(
    private readonly quota: Quota,
    private readonly wallet: Wallet,
    private readonly config: () => Promise<AppConfig>,
    private readonly onError: (message: string) => void = () => undefined,
  ) {}

  /**
   * Envios a mais que a conta liberaria hoje para quem ainda não tem: o que falta da cota de uma conta, descontado o
   * que este WhatsApp já usou hoje sem conta. 0 quando a conta não muda nada.
   */
  async unlockable(chat: string): Promise<number> {
    const { envios } = await this.config();
    if (envios.comConta <= envios.semConta) return 0;
    return this.quota.left(chat, envios.comConta);
  }

  async payer(chat: string, phone: string | undefined): Promise<Payer> {
    const account = await this.account(phone);
    const config = await this.config();
    if (account?.plan) {
      const left = await this.left(chat, account, config.envios.plano);
      return left > 0
        ? { kind: 'plan', account }
        : { kind: 'none', hasAccount: true, used: config.envios.plano, fairUse: true, account };
    }
    // Crédito antes da grátis: quem já pagou usa o saldo até acabar, sem limite diário.
    if (account && account.balance > 0) return { kind: 'credit', account };
    const limit = dailyLimit(config, account);
    const left = await this.left(chat, account, limit);
    if (left > 0) return account ? { kind: 'free', left, account } : { kind: 'free', left };
    const used = Math.max(limit, account?.freeToday ?? 0);
    return account ? { kind: 'none', hasAccount: true, used, account } : { kind: 'none', hasAccount: false, used };
  }

  /** Pacote só com plano ou crédito (1 por figurinha), a menos que PACOTES_GRATIS esteja ligado. */
  async packPayer(chat: string, phone: string | undefined): Promise<Payer> {
    const payer = await this.payer(chat, phone);
    if (payer.kind !== 'free' || (await this.config()).pacotesGratis) return payer;
    const { account } = payer;
    return account ? { kind: 'none', hasAccount: true, used: account.freeToday, account } : { kind: 'none', hasAccount: false, used: 0 };
  }

  /** Cobra o envio já entregue com som. Devolve o que sobrou, para avisar a pessoa. */
  async charge(chat: string, payer: Payer, detail?: ChargeDetail): Promise<{ freeLeft?: number; balance?: number }> {
    if (payer.kind === 'free' || payer.kind === 'plan') {
      await this.quota.use(chat);
      if (payer.account) {
        payer.account.freeToday++;
        try {
          const note = payer.kind === 'plan' ? ['Plano Ilimitado', detail?.note].filter(Boolean).join(' · ') : detail?.note;
          await this.wallet.useFree(payer.account.userId, { ...detail, note });
        } catch (error) {
          this.onError(`Não consegui registrar o envio: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      if (payer.kind === 'plan') return {};
      const limit = dailyLimit(await this.config(), payer.account);
      return { freeLeft: await this.left(chat, payer.account, limit) };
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

  /** O que sobra hoje de `limit`: a contagem do chat, limitada pelo que a conta já usou (de outro chat ou antes de reiniciar). */
  private async left(chat: string, account: Account | undefined, limit: number): Promise<number> {
    const left = await this.quota.left(chat, limit);
    return account ? Math.min(left, Math.max(0, limit - account.freeToday)) : left;
  }

  async account(phone: string | undefined): Promise<Account | undefined> {
    if (!phone) return undefined;
    try {
      return await this.wallet.find(phone);
    } catch (error) {
      this.onError(`Não consegui ler o saldo: ${error instanceof Error ? error.message : String(error)}`);
      return undefined;
    }
  }
}
