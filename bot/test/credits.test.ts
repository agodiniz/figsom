import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_CONFIG, parseConfig, type AppConfig } from '../src/app-config.ts';
import {
  Billing, DailyQuota, dayKey, needsWatermark, phoneCandidates, phoneFromJid, type Account, type Wallet,
} from '../src/credits.ts';

test('phone comes from the chat, or from the alt jid when the chat is @lid', () => {
  assert.equal(phoneFromJid('5511912345678@s.whatsapp.net'), '5511912345678');
  assert.equal(phoneFromJid('5511912345678:12@s.whatsapp.net'), '5511912345678');
  assert.equal(phoneFromJid('123456789012345@lid', '5511912345678@s.whatsapp.net'), '5511912345678');
  assert.equal(phoneFromJid('123456789012345@lid'), undefined);
});

test('Brazilian mobiles match with and without the extra 9', () => {
  assert.deepEqual(phoneCandidates('551187654321').sort(), ['551187654321', '5511987654321'].sort());
  assert.deepEqual(phoneCandidates('5511987654321').sort(), ['551187654321', '5511987654321'].sort());
  assert.deepEqual(phoneCandidates('14155550100'), ['14155550100']);
});

test('the daily count turns over at midnight in Brasília, not UTC', async () => {
  assert.equal(dayKey(new Date('2026-12-02T02:30:00Z')), '2026-12-01');
  assert.equal(dayKey(new Date('2026-12-02T03:30:00Z')), '2026-12-02');
  const quota = new DailyQuota();
  const night = new Date('2026-12-02T02:00:00Z');
  await quota.use('a', night);
  await quota.use('a', night);
  assert.equal(await quota.left('a', 2, night), 0);
  assert.equal(await quota.left('b', 2, night), 2);
  assert.equal(await quota.left('a', 2, new Date('2026-12-02T04:00:00Z')), 2);
});

const PHONE = '5511912345678';

type State = { balance?: number; freeToday?: number; plan?: boolean };

/** Contas pelo telefone; o id da conta é o próprio telefone. */
function fakeWallet(accounts: Record<string, State>) {
  const spent: string[] = [];
  const free: { userId: string; note?: string }[] = [];
  const wallet: Wallet = {
    async find(phone): Promise<Account | undefined> {
      const state = accounts[phone];
      return state && { userId: phone, balance: state.balance ?? 0, freeToday: state.freeToday ?? 0, plan: state.plan ?? false };
    },
    confirmPhone: async () => undefined,
    createLink: async () => undefined,
    startLogin: async () => ({ status: 'expired' }),
    purchased: async () => 0,
    expiring: async () => [],
    async useFree(userId, detail) {
      free.push({ userId, note: detail?.note });
      accounts[userId]!.freeToday = (accounts[userId]!.freeToday ?? 0) + 1;
    },
    async spend(userId) {
      const state = accounts[userId]!;
      if ((state.balance ?? 0) < 1) return undefined;
      spent.push(userId);
      return --state.balance!;
    },
  };
  return { wallet, spent, free };
}

function billing(wallet: Wallet, config: AppConfig = DEFAULT_CONFIG, errors: string[] = []) {
  return new Billing(new DailyQuota(), wallet, async () => config, (message) => errors.push(message));
}

/** Envia até ser bloqueado. Devolve os tipos de pagamento, na ordem. */
async function drain(bill: Billing, chat: string, phone: string | undefined, pack = false) {
  const kinds: string[] = [];
  for (let i = 0; i < 200; i++) {
    const payer = await (pack ? bill.packPayer(chat, phone) : bill.payer(chat, phone));
    if (payer.kind === 'none') return { kinds, blocked: payer };
    kinds.push(payer.kind);
    await bill.charge(chat, payer);
  }
  throw new Error('nunca bloqueou');
}

test('without an account: 1 send a day, with the seal; the 2nd is blocked', async () => {
  const bill = billing(fakeWallet({}).wallet);
  const payer = await bill.payer('c', PHONE);
  assert.equal(payer.kind, 'free');
  assert.equal(needsWatermark(payer), true);
  const { kinds, blocked } = await drain(bill, 'c', PHONE);
  assert.deepEqual(kinds, ['free']);
  assert.deepEqual(blocked, { kind: 'none', hasAccount: false, used: 1 });
});

test('with a free account: 5 sends a day, without the seal; the 6th is blocked', async () => {
  const bill = billing(fakeWallet({ [PHONE]: {} }).wallet);
  assert.equal(needsWatermark(await bill.payer('c', PHONE)), false);
  const { kinds, blocked } = await drain(bill, 'c', PHONE);
  assert.equal(kinds.length, 5);
  assert.equal(blocked.hasAccount, true);
  assert.equal(blocked.used, 5);
});

test('confirming the account the same day frees the rest of the account quota, not a new one', async () => {
  const accounts: Record<string, State> = {};
  const bill = billing(fakeWallet(accounts).wallet);
  assert.equal(await bill.unlockable(PHONE), 5);
  await drain(bill, PHONE, PHONE);
  assert.equal(await bill.unlockable(PHONE), 4);
  accounts[PHONE] = {};
  assert.equal((await drain(bill, PHONE, PHONE)).kinds.length, 4);
});

test('the plan: 50 sends a day without touching credits, then fair use', async () => {
  const { wallet, spent, free } = fakeWallet({ [PHONE]: { plan: true, balance: 7 } });
  const bill = billing(wallet);
  const { kinds, blocked } = await drain(bill, 'c', PHONE);
  assert.equal(kinds.length, 50);
  assert.ok(kinds.every((kind) => kind === 'plan'));
  assert.equal(blocked.fairUse, true);
  assert.deepEqual(spent, []);
  assert.equal(free.length, 50);
  assert.equal(free[0]!.note, 'Plano Ilimitado');
});

test('an expired plan goes back to the free rule without errors', async () => {
  const accounts: Record<string, State> = { [PHONE]: { plan: true } };
  const bill = billing(fakeWallet(accounts).wallet);
  assert.equal((await bill.payer('c', PHONE)).kind, 'plan');
  accounts[PHONE]!.plan = false;
  assert.equal((await bill.payer('c', PHONE)).kind, 'free');
});

test('old credits are spent first, with no daily limit; at zero the account goes back to the free rule', async () => {
  const { wallet, spent } = fakeWallet({ [PHONE]: { balance: 8 } });
  const bill = billing(wallet);
  const first = await bill.payer('c', PHONE);
  assert.equal(first.kind, 'credit');
  assert.equal(needsWatermark(first), false);
  assert.deepEqual(await bill.charge('c', first), { balance: 7 });
  const { kinds } = await drain(bill, 'c', PHONE);
  // Os 7 créditos que sobraram e, depois, as 5 grátis do dia inteiras.
  assert.deepEqual(kinds, [...Array<string>(7).fill('credit'), ...Array<string>(5).fill('free')]);
  assert.equal(spent.length, 8);
});

test('a negative balance (refund) falls back to the free quota', async () => {
  const bill = billing(fakeWallet({ [PHONE]: { balance: -3 } }).wallet);
  assert.equal((await bill.payer('c', PHONE)).kind, 'free');
});

test('sends already used by the account count, even from another chat', async () => {
  const bill = billing(fakeWallet({ [PHONE]: { freeToday: 4 } }).wallet);
  assert.equal((await drain(bill, 'another-chat', PHONE)).kinds.length, 1);
});

test('packs need the plan or credit: free sends are not enough', async () => {
  const guest = billing(fakeWallet({}).wallet);
  assert.equal((await guest.packPayer('c', PHONE)).kind, 'none');
  const free = billing(fakeWallet({ [PHONE]: {} }).wallet);
  assert.equal((await free.packPayer('c', PHONE)).kind, 'none');
  const plan = billing(fakeWallet({ [PHONE]: { plan: true } }).wallet);
  assert.equal((await plan.packPayer('c', PHONE)).kind, 'plan');
  // 3 créditos pagam 3 figurinhas do pacote, mesmo com grátis sobrando.
  const credit = billing(fakeWallet({ [PHONE]: { balance: 3 } }).wallet);
  assert.deepEqual((await drain(credit, 'c', PHONE, true)).kinds, ['credit', 'credit', 'credit']);
  // PACOTES_GRATIS ligado volta a aceitar a cota grátis.
  const open = billing(fakeWallet({ [PHONE]: {} }).wallet, { ...DEFAULT_CONFIG, pacotesGratis: true });
  assert.equal((await open.packPayer('c', PHONE)).kind, 'free');
});

test('limits come from the configuration, without a deploy', async () => {
  const config = parseConfig([
    { key: 'envios_dia_sem_conta', value: 2 },
    { key: 'envios_dia_com_conta', value: 3 },
    { key: 'envios_dia_plano', value: 4 },
  ]);
  assert.equal((await drain(billing(fakeWallet({}).wallet, config), 'c', undefined)).kinds.length, 2);
  assert.equal((await drain(billing(fakeWallet({ [PHONE]: {} }).wallet, config), 'c', PHONE)).kinds.length, 3);
  assert.equal((await drain(billing(fakeWallet({ [PHONE]: { plan: true } }).wallet, config), 'c', PHONE)).kinds.length, 4);
});

test('a broken or hostile configuration falls back to the defaults', () => {
  const config = parseConfig([
    { key: 'envios_dia_sem_conta', value: -1 },
    { key: 'envios_dia_com_conta', value: '999' },
    { key: 'pacotes_gratis', value: 'true' },
    { key: 'planos', value: { mensal: { valor: 1, dias: 100000 }, anual: null } },
  ]);
  assert.deepEqual(config, DEFAULT_CONFIG);
  assert.deepEqual(parseConfig([{ key: 'planos', value: null }]).planos, DEFAULT_CONFIG.planos);
});

test('a database error never blocks a free send and never charges twice', async () => {
  const down = async (): Promise<never> => {
    throw new Error('down');
  };
  const broken: Wallet = {
    find: down, spend: down, useFree: down, confirmPhone: down, createLink: down, purchased: down, expiring: down,
    startLogin: async () => { throw new Error('banco fora'); },
  };
  const errors: string[] = [];
  const bill = billing(broken, DEFAULT_CONFIG, errors);
  assert.equal((await bill.payer('c', PHONE)).kind, 'free');
  assert.deepEqual(await bill.charge('c', { kind: 'credit', account: { userId: 'u', balance: 3, freeToday: 0, plan: false } }), {});
  assert.equal(errors.length, 2);
});

test('phone confirmation codes hash like the site and emails are masked in the reply', async () => {
  const { hashPhoneCode, maskEmail } = await import('../src/credits.ts');
  const { createHash } = await import('node:crypto');
  assert.equal(hashPhoneCode('abcd234xyz'), createHash('sha256').update('ABCD234XYZ').digest('hex'));
  assert.equal(maskEmail('maria.silva@gmail.com'), 'ma***@gmail.com');
});

test('one-tap links: only Brazilian mobiles, hashed like the site', async () => {
  const { sitePhone, newLinkToken, hashLinkToken } = await import('../src/credits.ts');
  const { createHash } = await import('node:crypto');
  assert.equal(sitePhone('551187654321'), '5511987654321');
  assert.equal(sitePhone('14155550100'), undefined);
  const token = newLinkToken();
  assert.match(token, /^[A-Za-z0-9_-]{22}$/);
  assert.notEqual(token, newLinkToken());
  assert.equal(hashLinkToken(token), createHash('sha256').update(`figsom-whatsapp:${token}`).digest('hex'));
});

test('messages: plan offers, account invite, packs, links and credits', async () => {
  const text = await import('../src/request.ts');
  const plan = text.planLink('https://site', 'limite_envio');
  assert.equal(plan, 'https://site/plano?de=bot&origem=limite_envio&ponto=limite_envio&utm_source=whatsapp&utm_medium=bot&utm_campaign=limite_envio');
  assert.match(text.sendLimitText(plan), /^Você usou seus envios grátis de hoje\. Amanhã tem mais, ou libere envios ilimitados e pacotes no Plano Ilimitado: https:/);

  const offer = { guestPerDay: 1, unlock: 4, accountPerDay: 5 };
  const oneTap = 'https://site/whatsapp/abc';
  const last = text.guestLimitText('https://site', offer, 'ultima', oneTap);
  assert.match(last, /^Esse foi o seu último envio grátis de hoje: sem conta, é 1 envio grátis por dia\./);
  assert.match(last, /libere mais 4 hoje, sem pagar nada\. Com conta, são 5 por dia, sem o selo/);
  assert.equal(last.match(/https:\/\//g)?.length, 1);
  assert.match(text.guestLimitText('https://site', offer, 'bloqueado', oneTap, 'link'), /^Sem conta, é 1 criação por link por dia, e hoje já foi\./);
  assert.doesNotMatch(text.guestShortText(offer, 'bloqueado'), /https?:/);

  assert.match(text.linkLimitText('https://site', plan), /vídeo da galeria, que não tem limite: https:\/\/site\/criar.*Plano Ilimitado: https:\/\/site\/plano/s);
  assert.doesNotMatch(text.linkLimitText('https://site'), /Plano/);
  assert.match(text.packOfferText(plan), /Plano Ilimitado.*https:\/\/site\/plano/);
  assert.equal(text.usageText({ balance: 12 }), 'Enviado com 1 crédito. Saldo: 12.');
  assert.match(text.creditsGoneText(plan), /^Seus créditos acabaram\./);
  assert.match(text.sealOfferText('https://site', 5, oneTap), /conta grátis.*5 envios grátis por dia: https:\/\/site\/whatsapp\/abc$/);
  assert.match(text.planExpiringText('https://site', 3, '16/12'), /vence em 3 dias \(16\/12\)/);
  assert.match(text.planExpiringText('https://site', 0, '13/12', true), /venceu hoje/);
  assert.match(text.phoneConfirmedText('Maria Silva', 'ma***@x.com', 'https://site', 5), /^Pronto, Maria!.*5 envios grátis por dia, sem o selo/);

  // Nada no bot vende crédito nem fala em baixar vídeo de rede social.
  const all = Object.values(text).filter((value) => typeof value === 'string').join(' ')
    + [last, text.sendLimitText(plan), text.packOfferText(plan), text.linkLimitText('https://site', plan), text.creditsGoneText(plan)].join(' ');
  assert.doesNotMatch(all, /R\$|compre|comprar créditos|baixar vídeo/i);
});

test('the queue puts plan holders ahead of the others, keeping their own order', async () => {
  const { JobQueue } = await import('../src/request.ts');
  const queue = new JobQueue(10);
  const order: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  queue.add('first', () => gate);
  await new Promise((resolve) => setImmediate(resolve));
  for (const [owner, priority] of [['a', false], ['b', false], ['p1', true], ['p2', true]] as const) {
    queue.add(owner, async () => void order.push(owner), priority);
  }
  release();
  await queue.idle();
  assert.deepEqual(order, ['p1', 'p2', 'a', 'b']);
});
