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

/** 1 sem conta e 5 com conta, fixos aqui para os testes da mecânica não mudarem junto com o padrão. */
const WIDE: AppConfig = { ...DEFAULT_CONFIG, envios: { semConta: 1, comConta: 5, plano: 50 } };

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

test('by default: 1 send a day without an account, 5 with one, always with the watermark', async () => {
  const guest = billing(fakeWallet({}).wallet);
  const first = await guest.payer('c', PHONE);
  assert.equal(first.kind, 'free');
  assert.equal(needsWatermark(first), true);
  const guestRun = await drain(guest, 'c', PHONE);
  assert.deepEqual(guestRun.kinds, ['free']);
  assert.equal(guestRun.blocked.hasAccount, false);

  const bill = billing(fakeWallet({ [PHONE]: {} }).wallet);
  const payer = await bill.payer('c', PHONE);
  assert.equal(payer.kind, 'free');
  assert.equal(needsWatermark(payer), true);
  const { kinds, blocked } = await drain(bill, 'c', PHONE);
  assert.deepEqual(kinds, ['free', 'free', 'free', 'free', 'free']);
  assert.equal(blocked.hasAccount, true);
});

test('without an account: 1 send a day, with the seal; the 2nd is blocked', async () => {
  const bill = billing(fakeWallet({}).wallet, WIDE);
  const payer = await bill.payer('c', PHONE);
  assert.equal(payer.kind, 'free');
  assert.equal(needsWatermark(payer), true);
  const { kinds, blocked } = await drain(bill, 'c', PHONE);
  assert.deepEqual(kinds, ['free']);
  assert.deepEqual(blocked, { kind: 'none', hasAccount: false, used: 1 });
});

test('with a free account: 5 sends a day, with the watermark; the 6th is blocked', async () => {
  const bill = billing(fakeWallet({ [PHONE]: {} }).wallet, WIDE);
  assert.equal(needsWatermark(await bill.payer('c', PHONE)), true);
  const { kinds, blocked } = await drain(bill, 'c', PHONE);
  assert.equal(kinds.length, 5);
  assert.equal(blocked.hasAccount, true);
  assert.equal(blocked.used, 5);
});

test('confirming the account the same day frees the rest of the account quota, not a new one', async () => {
  const accounts: Record<string, State> = {};
  const bill = billing(fakeWallet(accounts).wallet, WIDE);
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
  const bill = billing(wallet, WIDE);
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
  const bill = billing(fakeWallet({ [PHONE]: { freeToday: 4 } }).wallet, WIDE);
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
  const bill = billing(broken, WIDE, errors);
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

test('messages: credit offers, account invite, packs, links and the watermark', async () => {
  const text = await import('../src/request.ts');
  const credits = text.creditsLink('https://site', 'limite_envio');
  assert.equal(credits, 'https://site/creditos?de=bot&origem=limite_envio&utm_source=whatsapp&utm_medium=bot&utm_campaign=limite_envio');
  assert.match(text.sendLimitText(credits), /^Seus envios grátis de hoje acabaram\. Amanhã tem mais, ou mande agora sem marca d'água com créditos: 30 créditos por R\$ 4,99 no Pix\. https:/);
  assert.equal(
    text.signUpLink('https://site', 'aviso_sem_selo'),
    `https://site/cadastro?volta=${encodeURIComponent('/creditos?de=bot&origem=aviso_sem_selo&utm_source=whatsapp&utm_medium=bot&utm_campaign=aviso_sem_selo')}`,
  );

  // Sem conta não há envio: o primeiro pedido já pede a conta, com a oferta de tirar a marca.
  const none = { guestPerDay: 0, unlock: 1, accountPerDay: 1 };
  const oneTap = 'https://site/whatsapp/abc';
  const blocked = text.guestLimitText('https://site', none, 'bloqueado', oneTap);
  assert.match(blocked, /^Para receber figurinhas aqui, crie sua conta grátis\./);
  assert.match(blocked, /receba 1 envio grátis por dia, com marca d'água\. Para mandar sem marca: 30 créditos por R\$ 4,99/);
  assert.equal(blocked.match(/https:\/\//g)?.length, 1);
  assert.doesNotMatch(text.guestShortText(none, 'bloqueado'), /https?:|0 envio/);

  const offer = { guestPerDay: 1, unlock: 4, accountPerDay: 5 };
  const last = text.guestLimitText('https://site', offer, 'ultima', oneTap);
  assert.match(last, /^Esse foi o seu último envio grátis de hoje: sem conta, é 1 envio grátis por dia\./);
  assert.match(text.guestLimitText('https://site', offer, 'bloqueado', oneTap, 'link'), /^Sem conta, é 1 criação por link por dia, e hoje já foi\./);

  assert.match(text.linkLimitText('https://site', credits), /vídeo da galeria, que não tem limite: https:\/\/site\/criar.*sem marca d'água: https:\/\/site\/creditos/s);
  assert.match(text.packOfferText(credits), /1 por figurinha.*https:\/\/site\/creditos/);
  assert.equal(text.usageText({ balance: 12 }), 'Enviado com 1 crédito. Saldo: 12.');
  assert.match(text.creditsGoneText(credits), /^Seus créditos acabaram\. As próximas saem com marca d'água/);
  assert.equal(
    text.sealOfferText('https://site', true),
    "Sua figurinha foi com marca d'água. Para mandar sem marca, leve 30 créditos por R$ 4,99 no Pix: https://site/creditos?de=bot&origem=aviso_sem_selo&utm_source=whatsapp&utm_medium=bot&utm_campaign=aviso_sem_selo",
  );
  assert.match(text.sealOfferText('https://site', false, oneTap), /no Pix: https:\/\/site\/whatsapp\/abc$/);
  assert.match(text.planExpiringText('https://site', 3, '16/12'), /vence em 3 dias \(16\/12\)/);
  assert.match(text.phoneConfirmedText('Maria Silva', 'ma***@x.com', 'https://site', 1), /^Pronto, Maria!.*1 envio grátis por dia, com marca d'água/);

  // Fora o aviso de vencimento de quem já assinou, nada no bot vende o plano.
  const all = [blocked, text.sendLimitText(credits), text.packOfferText(credits), text.linkLimitText('https://site', credits),
    text.creditsGoneText(credits), text.sealOfferText('https://site', true), text.packShortText(2, 5, credits)].join(' ');
  assert.doesNotMatch(all, /Plano Ilimitado|\/plano|baixar vídeo/i);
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
