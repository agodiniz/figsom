import assert from 'node:assert/strict';
import test from 'node:test';
import { Billing, DailyQuota, dayKey, phoneCandidates, phoneFromJid, type Wallet } from '../src/credits.ts';
import { noCreditsText, sealOfferText, usageText } from '../src/request.ts';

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

test('free quota turns over at midnight in Brasília, not UTC', async () => {
  assert.equal(dayKey(new Date('2026-12-02T02:30:00Z')), '2026-12-01');
  assert.equal(dayKey(new Date('2026-12-02T03:30:00Z')), '2026-12-02');
  const quota = new DailyQuota(2);
  const night = new Date('2026-12-02T02:00:00Z');
  await quota.use('a', night);
  await quota.use('a', night);
  assert.equal(await quota.left('a', undefined, night), 0);
  assert.equal(await quota.left('b', undefined, night), 2);
  assert.equal(await quota.left('a', undefined, new Date('2026-12-02T04:00:00Z')), 2);
});

function fakeWallet(
  balances: Record<string, number>,
  freeToday: Record<string, number> = {},
): Wallet & { spent: string[]; details: unknown[]; free: unknown[] } {
  const spent: string[] = [];
  const details: unknown[] = [];
  const free: unknown[] = [];
  return {
    spent,
    details,
    free,
    async find(phone) {
      const userId = Object.keys(balances).find((id) => id === phone);
      return userId ? { userId, balance: balances[userId]!, freeToday: freeToday[userId] ?? 0 } : undefined;
    },
    async confirmPhone() {
      return undefined;
    },
    async convertInvite() {
      return undefined;
    },
    async createLink() {
      return undefined;
    },
    async useFree(userId, detail) {
      free.push({ userId, detail });
      freeToday[userId] = (freeToday[userId] ?? 0) + 1;
    },
    async spend(userId, detail) {
      if ((balances[userId] ?? 0) < 1) return undefined;
      spent.push(userId);
      details.push(detail);
      return --balances[userId]!;
    },
  };
}

test('with credit, every sticker costs 1 credit and the free quota stays for when the balance runs out', async () => {
  const wallet = fakeWallet({ '5511912345678': 2 });
  const billing = new Billing(new DailyQuota(2), wallet);
  const chat = 'chat';
  const phone = '5511912345678';

  // Saldo 2: as duas primeiras gastam crédito, e as grátis do dia não são tocadas.
  for (const [index, expected] of [1, 0].entries()) {
    const payer = await billing.payer(chat, phone);
    assert.equal(payer.kind, 'credit');
    assert.deepEqual(await billing.charge(chat, payer, { stickerId: `paid${index}` }), { balance: expected });
  }
  assert.deepEqual(wallet.spent, ['5511912345678', '5511912345678']);
  assert.deepEqual(wallet.free, []);

  // Saldo zero no mesmo dia: as 2 grátis voltam inteiras.
  const free = await billing.payer(chat, phone);
  assert.equal(free.kind, 'free');
  assert.equal(free.kind === 'free' && free.left, 2);
  assert.deepEqual(await billing.charge(chat, free, { stickerId: 'free1' }), { freeLeft: 1 });
  assert.deepEqual(wallet.free, [{ userId: '5511912345678', detail: { stickerId: 'free1' } }]);
  assert.deepEqual(await billing.charge(chat, await billing.payer(chat, phone)), { freeLeft: 0 });

  assert.deepEqual(await billing.payer(chat, phone), {
    kind: 'none',
    hasAccount: true,
    account: { userId: phone, balance: 0, freeToday: 2 },
  });
  assert.deepEqual(await billing.payer('other', undefined), { kind: 'free', left: 2, source: 'base' });
  const stranger = new Billing(new DailyQuota(0), wallet);
  assert.deepEqual(await stranger.payer('x', '5521999999999'), { kind: 'none', hasAccount: false });
});

test('a negative balance (refund) falls back to the free quota, with the seal', async () => {
  const wallet = fakeWallet({ '5511912345678': -3 });
  const billing = new Billing(new DailyQuota(1), wallet);
  const payer = await billing.payer('c', '5511912345678');
  assert.equal(payer.kind, 'free');
});

test('free stickers already used by the account count against the quota, even from another chat', async () => {
  const wallet = fakeWallet({ '5511912345678': 0 }, { '5511912345678': 2 });
  const billing = new Billing(new DailyQuota(3), wallet);
  const payer = await billing.payer('fresh-chat', '5511912345678');
  assert.equal(payer.kind, 'free');
  assert.equal(payer.kind === 'free' && payer.left, 1);
  assert.deepEqual(await billing.charge('fresh-chat', payer), { freeLeft: 0 });
  assert.deepEqual(await billing.payer('fresh-chat', '5511912345678'), {
    kind: 'none',
    hasAccount: true,
    account: { userId: '5511912345678', balance: 0, freeToday: 3 },
  });
  assert.deepEqual(await billing.available('another-chat', '5511912345678'), { total: 0, hasAccount: true });
});

test('a database error never blocks a free sticker and never charges twice', async () => {
  const broken: Wallet = {
    find: async () => {
      throw new Error('down');
    },
    spend: async () => {
      throw new Error('down');
    },
    useFree: async () => {
      throw new Error('down');
    },
    confirmPhone: async () => {
      throw new Error('down');
    },
    convertInvite: async () => {
      throw new Error('down');
    },
    createLink: async () => {
      throw new Error('down');
    },
  };
  const errors: string[] = [];
  const billing = new Billing(new DailyQuota(1), broken, (message) => errors.push(message));
  assert.equal((await billing.payer('c', '5511912345678')).kind, 'free');
  assert.deepEqual(await billing.available('c', '5511912345678'), { total: 1, hasAccount: false });
  assert.deepEqual(await billing.charge('c', { kind: 'credit', account: { userId: 'u', balance: 3, freeToday: 0 } }), {});
  assert.equal(errors.length, 3);
});

test('messages point to the right page and say what is left', () => {
  assert.match(noCreditsText('https://site', 3, true), /3 figurinhas grátis.*\n\n.*sem o selo: https:\/\/site\/creditos\?de=bot/s);
  assert.match(
    noCreditsText('https://site', 3, false),
    /este número de WhatsApp.*https:\/\/site\/cadastro\?volta=%2Fcreditos%3Fde%3Dbot/,
  );
  assert.match(
    sealOfferText('https://site', true),
    /^Quer sem o selo\?.*https:\/\/site\/creditos\?de=bot&origem=aviso_sem_selo&utm_source=whatsapp&utm_medium=bot&utm_campaign=aviso_sem_selo$/,
  );
  assert.match(sealOfferText('https://site', false), /https:\/\/site\/cadastro\?volta=/);
  assert.equal(usageText({ balance: 1 }), 'Usou 1 crédito. Resta 1.');
  assert.equal(usageText({ balance: 12 }), 'Usou 1 crédito. Restam 12.');
  assert.equal(usageText({ freeLeft: 0 }), 'Essa foi a última figurinha grátis de hoje.');
  assert.equal(usageText({ freeLeft: 2 }), 'Hoje ainda tem 2 grátis.');
  assert.equal(usageText({}), undefined);
});

test('phone confirmation codes hash like the site and emails are masked in the reply', async () => {
  const { hashPhoneCode, maskEmail } = await import('../src/credits.ts');
  const { createHash } = await import('node:crypto');
  assert.equal(hashPhoneCode('abcd234xyz'), createHash('sha256').update('ABCD234XYZ').digest('hex'));
  assert.equal(maskEmail('maria.silva@gmail.com'), 'ma***@gmail.com');
});

test('a confirmed account gets the account extra, each converted invite adds more up to the cap, in that order', async () => {
  const { dailyLimit, freeSource, inviteExtra, invitePhoneHash } = await import('../src/credits.ts');
  const rules = { base: 3, accountExtra: 2, perInvite: 2, inviteCap: 6, guest: 3 };
  assert.equal(dailyLimit(rules, undefined), 3);
  assert.equal(dailyLimit(rules, { userId: 'u', balance: 0, freeToday: 0 }), 5);
  assert.equal(dailyLimit(rules, { userId: 'u', balance: 0, freeToday: 0, invitesToday: 1 }), 7);
  assert.equal(inviteExtra(rules, 10), 6);
  assert.deepEqual([0, 2, 3, 4, 5, 9].map((used) => freeSource(rules, used)), ['base', 'base', 'conta', 'conta', 'convite', 'convite']);
  assert.equal(invitePhoneHash('551187654321'), invitePhoneHash('5511987654321'));

  const wallet = fakeWallet({ '5511912345678': 0 });
  const find = wallet.find.bind(wallet);
  wallet.find = async (phone) => {
    const account = await find(phone);
    return account && { ...account, invitesToday: 1 };
  };
  const billing = new Billing(new DailyQuota(3), wallet, undefined, rules);
  const sources: string[] = [];
  for (;;) {
    const payer = await billing.payer('chat', '5511912345678');
    if (payer.kind !== 'free') break;
    sources.push(payer.source);
    await billing.charge('chat', payer);
  }
  assert.deepEqual(sources, ['base', 'base', 'base', 'conta', 'conta', 'convite', 'convite']);
  // Sem conta, só a base.
  const anonymous = new Billing(new DailyQuota(3), wallet, undefined, rules);
  assert.equal((await anonymous.available('x', undefined)).total, 3);
});

test('without an account only the guest cap is free; confirming the account the same day frees the rest', async () => {
  const { accountLimit, dailyLimit, guestLimit } = await import('../src/credits.ts');
  const rules = { base: 3, accountExtra: 2, perInvite: 2, inviteCap: 6, guest: 1 };
  assert.equal(guestLimit(rules), 1);
  assert.equal(accountLimit(rules), 5);
  assert.equal(dailyLimit(rules, undefined), 1);
  assert.equal(dailyLimit(rules, { userId: 'u', balance: 0, freeToday: 0 }), 5);
  // O teto sem conta nunca passa da base.
  assert.equal(guestLimit({ ...rules, guest: 9 }), 3);

  const phone = '5511912345678';
  const balances: Record<string, number> = {};
  const wallet = fakeWallet(balances);
  const billing = new Billing(new DailyQuota(3), wallet, undefined, rules);
  assert.equal(await billing.unlockable(phone), 5);
  const first = await billing.payer(phone, phone);
  assert.equal(first.kind, 'free');
  assert.deepEqual(await billing.charge(phone, first), { freeLeft: 0 });
  assert.deepEqual(await billing.payer(phone, phone), { kind: 'none', hasAccount: false });
  assert.equal((await billing.available(phone, phone)).total, 0);
  // A conta liberaria as 4 que faltam hoje (5 menos a que já foi).
  assert.equal(await billing.unlockable(phone), 4);

  // Confirmou o WhatsApp numa conta no mesmo dia: sobram 4, não 5.
  balances[phone] = 0;
  assert.equal((await billing.available(phone, phone)).total, 4);
  let sent = 0;
  for (;;) {
    const payer = await billing.payer(phone, phone);
    if (payer.kind !== 'free') break;
    await billing.charge(phone, payer);
    sent++;
  }
  assert.equal(sent, 4);

  // Sem teto (guest igual à base), a conta só libera o extra dela.
  const open = new Billing(new DailyQuota(3), fakeWallet({}), undefined, { ...rules, guest: 3 });
  assert.equal((await open.available('x', undefined)).total, 3);
  // Sem extra de conta e com o teto na base, a conta não libera nada: sem convite para a conta.
  const none = new Billing(new DailyQuota(3), fakeWallet({}), undefined, { base: 3, accountExtra: 0, guest: 3 });
  assert.equal(await none.unlockable('x'), 0);
});

test('the account offer replaces the seal offer: one link, to the wallet, and a short version without it', async () => {
  const { guestLimitText, guestShortText, accountLink } = await import('../src/request.ts');
  const offer = { guestPerDay: 1, unlock: 4, accountPerDay: 5 };
  const oneTap = 'https://site/whatsapp/abc?origem=conta_gratis';

  const last = guestLimitText('https://site', offer, 'ultima', oneTap);
  assert.match(last, /^Essa foi a sua figurinha grátis de hoje: sem conta, é 1 por dia\./);
  assert.match(last, /libere mais 4 hoje, sem pagar nada\. Com conta, são 5 figurinhas grátis por dia/);
  assert.equal(last.match(/https:\/\//g)?.length, 1);
  assert.doesNotMatch(last, /créditos|R\$/);

  const blocked = guestLimitText('https://site', offer, 'bloqueado');
  assert.match(blocked, /^Sem conta, é 1 figurinha grátis por dia, e a de hoje já foi\./);
  assert.match(blocked, /https:\/\/site\/cadastro\?volta=%2Fcarteira%3Forigem%3Dconta_gratis/);
  assert.match(blocked, /Carteira do site: https:\/\/site\/carteira$/);
  assert.match(accountLink('https://site'), /utm_campaign%3Dconta_gratis/);

  const short = guestShortText(offer, 'bloqueado');
  assert.doesNotMatch(short, /https?:/);
  assert.match(short, /são 5 figurinhas grátis por dia\. Senão, amanhã tem mais\.$/);
  assert.match(guestShortText({ ...offer, guestPerDay: 2 }, 'ultima'), /^Essa foi a última figurinha grátis de hoje: sem conta, são 2 por dia\./);
});

test('limit messages offer the account extra to strangers and the invite to accounts', async () => {
  const { phoneConfirmedText } = await import('../src/request.ts');
  assert.match(noCreditsText('https://site', 3, false, 2), /\+2 grátis por dia/);
  assert.match(noCreditsText('https://site', 3, true, 2), /Convide amigos.*https:\/\/site\/carteira$/);
  assert.doesNotMatch(noCreditsText('https://site', 3, false, 0), /grátis por dia/);
  assert.match(phoneConfirmedText('Maria Silva', 'ma***@x.com', 'https://site', 2), /^Pronto, Maria!.*\+2 grátis por dia/);
});

test('one-tap links: only Brazilian mobiles, hashed like the site, and the message uses them for strangers', async () => {
  const { sitePhone, newLinkToken, hashLinkToken } = await import('../src/credits.ts');
  const { sealOfferText: seal } = await import('../src/request.ts');
  const { createHash } = await import('node:crypto');
  assert.equal(sitePhone('551187654321'), '5511987654321');
  assert.equal(sitePhone('5511987654321'), '5511987654321');
  assert.equal(sitePhone('14155550100'), undefined);
  const token = newLinkToken();
  assert.match(token, /^[A-Za-z0-9_-]{22}$/);
  assert.notEqual(token, newLinkToken());
  assert.equal(hashLinkToken(token), createHash('sha256').update(`figsom-whatsapp:${token}`).digest('hex'));

  const link = 'https://site/whatsapp/abc';
  assert.match(noCreditsText('https://site', 3, false, 2, link), /confirma este WhatsApp, sem código.*https:\/\/site\/whatsapp\/abc/s);
  assert.doesNotMatch(noCreditsText('https://site', 3, false, 2, link), /Carteira do site/);
  assert.match(seal('https://site', false, link), /https:\/\/site\/whatsapp\/abc$/);
  assert.match(
    seal('https://site', true, link),
    /creditos\?de=bot&origem=aviso_sem_selo&utm_source=whatsapp&utm_medium=bot&utm_campaign=aviso_sem_selo$/,
  );
});
