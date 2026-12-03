import assert from 'node:assert/strict';
import test from 'node:test';
import { Billing, DailyQuota, dayKey, phoneCandidates, phoneFromJid, type Wallet } from '../src/credits.ts';
import { noCreditsText, usageText } from '../src/request.ts';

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
  assert.equal(await quota.left('a', night), 0);
  assert.equal(await quota.left('b', night), 2);
  assert.equal(await quota.left('a', new Date('2026-12-02T04:00:00Z')), 2);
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

test('billing uses the free quota first, then one credit per sticker, then stops', async () => {
  const wallet = fakeWallet({ '5511912345678': 1 });
  const billing = new Billing(new DailyQuota(1), wallet);
  const chat = 'chat';
  const phone = '5511912345678';

  const first = await billing.payer(chat, phone);
  assert.equal(first.kind, 'free');
  assert.deepEqual(await billing.charge(chat, first, { stickerId: 'free1' }), { freeLeft: 0 });
  assert.deepEqual(wallet.free, [{ userId: '5511912345678', detail: { stickerId: 'free1' } }]);

  const second = await billing.payer(chat, phone);
  assert.equal(second.kind, 'credit');
  assert.deepEqual(await billing.charge(chat, second, { stickerId: 'abc' }), { balance: 0 });
  assert.deepEqual(wallet.spent, ['5511912345678']);
  assert.deepEqual(wallet.details, [{ stickerId: 'abc' }]);

  assert.deepEqual(await billing.payer(chat, phone), { kind: 'none', hasAccount: true });
  assert.deepEqual(await billing.payer('other', undefined), { kind: 'free', left: 1 });
  const stranger = new Billing(new DailyQuota(0), wallet);
  assert.deepEqual(await stranger.payer('x', '5521999999999'), { kind: 'none', hasAccount: false });
});

test('free stickers already used by the account count against the quota, even from another chat', async () => {
  const wallet = fakeWallet({ '5511912345678': 0 }, { '5511912345678': 2 });
  const billing = new Billing(new DailyQuota(3), wallet);
  const payer = await billing.payer('fresh-chat', '5511912345678');
  assert.equal(payer.kind, 'free');
  assert.equal(payer.kind === 'free' && payer.left, 1);
  assert.deepEqual(await billing.charge('fresh-chat', payer), { freeLeft: 0 });
  assert.deepEqual(await billing.payer('fresh-chat', '5511912345678'), { kind: 'none', hasAccount: true });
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
  };
  const errors: string[] = [];
  const billing = new Billing(new DailyQuota(1), broken, (message) => errors.push(message));
  assert.equal((await billing.payer('c', '5511912345678')).kind, 'free');
  assert.deepEqual(await billing.available('c', '5511912345678'), { total: 1, hasAccount: false });
  assert.deepEqual(await billing.charge('c', { kind: 'credit', account: { userId: 'u', balance: 3, freeToday: 0 } }), {});
  assert.equal(errors.length, 3);
});

test('messages point to the right page and say what is left', () => {
  assert.match(noCreditsText('https://site', 3, true), /3 figurinhas grátis.*\n\n.*https:\/\/site\/creditos/s);
  assert.match(noCreditsText('https://site', 3, false), /este número de WhatsApp.*https:\/\/site\/cadastro/);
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
