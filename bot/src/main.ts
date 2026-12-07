/**
 * Bot de WhatsApp do Figurinhas com áudio.
 *
 * O site abre wa.me/<número>?text=… FIG-<id>. Quando a mensagem chega, o bot busca a
 * figurinha publicada, converte para WebP animado + Ogg/Opus e responde com a figurinha
 * com som. Com PACOTE-<id>, manda todas as figurinhas do pacote, uma depois da outra.
 * Também aceita um link de TikTok, Instagram ou YouTube, com início opcional.
 * Qualquer outra mensagem fica sem resposta, para o bot poder rodar num número de uso pessoal.
 * Não grava conteúdo de conversas. De cada envio grava só o código de rastreio, com um hash do número (trace.ts).
 * Quem não tem crédito recebe a figurinha com o selo do site (assets/selo.png).
 *
 * Cliente não oficial (Baileys). O número pode ser bloqueado pelo WhatsApp.
 */
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import makeWASocket, {
  Browsers, DisconnectReason, fetchLatestWaWebVersion, getBinaryNodeChild, isJidBroadcast,
  isJidGroup, isJidNewsletter, normalizeMessageContent, useMultiFileAuthState,
  type WAMessage, type WASocket, type proto,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import QRCode from 'qrcode';
import { convertSticker, MAX_SECONDS, type ConvertedSticker } from './convert.ts';
import { checkTools, ConversionError } from './ffmpeg.ts';
import {
  BUSY_TEXT, ERROR_TEXT, FALLBACK_TEXT, JobQueue, LIMIT_TEXT, LruCache, NO_FREE_SHORT_TEXT, noCreditsText, NOT_FOUND_TEXT,
  PACK_LIMIT_TEXT, PACK_NOT_FOUND_TEXT, packDoneText, packShortText, packStartText, parseLinkRequest, parsePackCode,
  parsePhoneCode, parseStickerCode, parseStickerRef, PHONE_LIMIT_TEXT, PHONE_NOT_CONFIRMED_TEXT, PHONE_UNKNOWN_TEXT, phoneConfirmedText,
  guestLimitText, guestShortText, oneTapQuery, sealOfferText, SenderLimiter, SENT_TEXT, SILENT_TEXT, usageText,
  type BotOrigem, type GuestOffer, type LinkRequest,
} from './request.ts';
import { createAnalytics } from './analytics.ts';
import {
  accountLimit, Billing, createWallet, guestLimit, needsWatermark, phoneFromJid, type ChargeDetail, type Payer,
} from './credits.ts';
import { botNumberFromId, createHeartbeat, parsePriority } from './heartbeat.ts';
import { downloadFromLink, LinkError, PLATFORM_NAME } from './link-download.ts';
import { sendSoundSticker } from './sound-sticker.ts';
import { SendHealth } from './send-health.ts';
import { createHitStore, OnceNotice, personKey, SharedDailyQuota, SharedLimiter } from './shared-limits.ts';
import { createPackLookup, createRefLookup, createStickerLookup, downloadSource, type StickerSource } from './source.ts';
import { createTraceLog, newTraceId, type Origin } from './trace.ts';
import { addStickerMetadata } from './webp.ts';

const DATABASE_URL = process.env.DATABASE_URL?.trim();
const AUTH_DIR = process.env.AUTH_DIR || './sessao';
const SITE_URL = (process.env.SITE_URL || 'https://figurinhascomaudio.vercel.app').replace(/\/+$/, '');
const MAX_PER_SENDER = Number(process.env.MAX_PER_SENDER || 6);
const MAX_PENDING = Number(process.env.MAX_PENDING || 20);
/** Pacotes por chat a cada 10 minutos. Cada pacote tem até 30 figurinhas. */
const MAX_PACKS_PER_SENDER = Number(process.env.MAX_PACKS_PER_SENDER || 3);
/** Figurinhas com som grátis por número por dia. Depois, 1 crédito da conta do site por figurinha. */
/** 0 = número principal; 1 = reserva, que o site só usa quando o principal está fora do ar. */
const BOT_PRIORITY = parsePriority(process.env.BOT_PRIORITY);
const FREE_PER_DAY = Math.max(0, Number(process.env.FREE_PER_DAY ?? 3));
/**
 * Regras das grátis (iguais a lib/free-quota.ts do site): sem conta, só FREE_GUEST_PER_DAY das FREE_PER_DAY do dia (o
 * resto sai com a conta e o WhatsApp confirmado: número de conta é mais difícil de usar para abuso, que faz o WhatsApp
 * bloquear o bot). A conta ganha ainda ACCOUNT_EXTRA_PER_DAY, e os convites que viraram, mais.
 */
const FREE_RULES = {
  base: FREE_PER_DAY,
  guest: Math.max(0, Number(process.env.FREE_GUEST_PER_DAY ?? 1)),
  accountExtra: Math.max(0, Number(process.env.ACCOUNT_EXTRA_PER_DAY ?? 2)),
  perInvite: Math.max(0, Number(process.env.INVITE_EXTRA ?? 2)),
  inviteCap: Math.max(0, Number(process.env.INVITE_EXTRA_MAX_PER_DAY ?? 6)),
};
/** Pausa entre as figurinhas de um pacote, para não parecer disparo em massa. */
const PACK_GAP_MS = 1_500;
const MAX_AGE_SECONDS = 120;
/** Vídeo de link maior que isso: baixa só o trecho da figurinha. */
const MAX_LINK_BYTES = 50 * 1024 * 1024;
const STICKER_META = { packName: 'Figurinhas com áudio', publisher: new URL(SITE_URL).host };
/** Selo de quem não tem crédito (assets/selo.png). WATERMARK=off desliga. */
const WATERMARK_FILE =
  process.env.WATERMARK === 'off' ? undefined : process.env.WATERMARK_FILE || fileURLToPath(new URL('../assets/selo.png', import.meta.url));

const logger = pino({ level: process.env.LOG_LEVEL || 'silent' });
const log = (...parts: unknown[]) => console.log(`[${new Date().toISOString()}]`, ...parts);
const logError = (...parts: unknown[]) => console.error(`[${new Date().toISOString()}]`, ...parts);

if (!DATABASE_URL) {
  console.error('Falta DATABASE_URL (o mesmo banco Neon do site).');
  process.exit(1);
}

const findSticker = createStickerLookup(DATABASE_URL);
const findPack = createPackLookup(DATABASE_URL);
const findRef = createRefLookup(DATABASE_URL);
const queue = new JobQueue(MAX_PENDING);
/** Limites por pessoa no banco, valendo para os dois números (principal e reserva). Ver shared-limits.ts. */
const hits = createHitStore(DATABASE_URL);
const shared = (bucket: string, max: number, windowMs: number) =>
  new SharedLimiter(bucket, max, windowMs, hits, (message) => logError(message));
const stickerLimiter = shared('sticker', MAX_PER_SENDER, 10 * 60_000);
const packLimiter = shared('pack', MAX_PACKS_PER_SENDER, 10 * 60_000);
/**
 * Tetos do dia por pessoa e do bot inteiro por hora: muita figurinha saindo do mesmo número em pouco tempo
 * parece disparo em massa, e o WhatsApp bane o número do bot. O teto por hora é de cada número, então fica em memória.
 */
const DAY_MS = 24 * 60 * 60_000;
const dailyStickerLimiter = shared('sticker-day', Number(process.env.MAX_STICKERS_PER_DAY || 60), DAY_MS);
const dailyPackLimiter = shared('pack-day', Number(process.env.MAX_PACKS_PER_DAY || 10), DAY_MS);
const botHourLimiter = new SenderLimiter(Number(process.env.MAX_SENDS_PER_HOUR || 400), 60 * 60_000);
const ALL = 'bot';
/** Aviso de limite: no máximo um por número a cada hora. */
const limitNotice = new SenderLimiter(1, 60 * 60_000);
/**
 * Links de compra: o mesmo link repetido em muitas conversas parece disparo em massa. "Quer sem o selo?" vai uma vez
 * por pessoa, para sempre; o link de "acabaram as grátis", uma vez a cada 24 horas (depois, só o texto curto).
 */
const sealNotice = new OnceNotice('aviso-selo', hits, (message) => logError(message));
const noCreditsNotice = shared('aviso-sem-credito', 1, DAY_MS);
/** proto.WebMessageInfo.Status.DELIVERY_ACK: chegou ao celular (dois tiques). Leitura e reprodução vêm depois. */
const DELIVERY_ACK = 3;
/** proto.WebMessageInfo.Status.ERROR: o servidor recusou a mensagem. */
const MESSAGE_ERROR = 0;
/** O Baileys põe este texto no erro quando o WhatsApp restringiu a conta do bot. */
const ACCOUNT_RESTRICTED_TEXT = 'Your account has been restricted';
const cache = new LruCache<ConvertedSticker>(40);
const wallet = createWallet(DATABASE_URL);
const billing = new Billing(
  new SharedDailyQuota(FREE_PER_DAY, hits, (message) => logError(message)),
  wallet,
  (message) => logError(message),
  FREE_RULES,
);
/** Confirmações de WhatsApp por chat a cada 10 minutos: o código tem 50 bits, mas não custa barrar chute. */
const confirmLimiter = shared('confirm', 5, 10 * 60_000);
/** Respostas que não chegam a quem pediu: número bloqueado ou restrito que continua conectado. Ver send-health.ts. */
const health = new SendHealth({
  onChange: (healthy, reason) => {
    if (healthy) log(`Número saudável de novo (${reason}).`);
    else
      logError(
        `O número parece bloqueado ou restrito: ${reason}. O site passou a usar o reserva; testo de novo em 30 minutos.`,
      );
    heartbeat.now();
  },
});
const heartbeat = createHeartbeat(
  DATABASE_URL,
  () => botNumberFromId(socket?.user?.id),
  BOT_PRIORITY,
  () => health.healthy(),
  (message) => logError(message),
);
const traceLog = createTraceLog(DATABASE_URL);
/** Eventos do funil no PostHog (analytics.ts). Sem POSTHOG_KEY, desligado. */
const analytics = createAnalytics(
  process.env.POSTHOG_KEY?.trim(),
  process.env.POSTHOG_HOST?.trim() || undefined,
  (message) => logError(message),
  { cota_base: FREE_PER_DAY, cota_sem_conta: guestLimit(FREE_RULES) },
);

/** Como a figurinha foi paga, para o evento figurinha_enviada_bot. A que saiu sem som não é cobrada. */
function paidWith(payer: Payer, withSound: boolean): string {
  if (!withSound) return 'nada_sem_som';
  return payer.kind === 'credit' ? 'credito' : payer.kind === 'free' ? 'gratis' : 'nada';
}

function accountId(payer: Payer): string | undefined {
  return payer.account?.userId;
}

/** Contas já conferidas nesta execução: o convite só precisa ser tentado uma vez por conta. */
const inviteChecked = new Set<string>();

/**
 * Depois de entregar: conta a grátis extra usada e, na primeira figurinha de uma conta convidada com o WhatsApp
 * confirmado, faz o convite virar (convite_convertido). Nunca derruba a entrega.
 */
async function afterDelivery(payer: Payer, phone: string | undefined, who: { person: string; userId?: string }, withSound: boolean) {
  if (withSound && payer.kind === 'free' && payer.source !== 'base') {
    await analytics.capture('extra_gratis_usado', who, { motivo: payer.source });
  }
  const userId = accountId(payer);
  if (!userId || !phone || inviteChecked.has(userId)) return;
  inviteChecked.add(userId);
  if (inviteChecked.size > 20_000) inviteChecked.clear();
  try {
    const inviterId = await wallet.convertInvite(userId, phone);
    if (inviterId) await analytics.capture('convite_convertido', who, { quem_convidou: inviterId });
  } catch (error) {
    inviteChecked.delete(userId);
    logError('Não consegui conferir o convite:', errorText(error));
  }
}

/**
 * Link de um toque para quem ainda não tem conta com este WhatsApp confirmado: cadastro com o número preenchido, ou
 * entrar, e o número confirmado sem código. Sem número (chat @lid sem o alternativo) ou com o banco fora: undefined, e
 * a mensagem usa o link comum do cadastro.
 */
async function oneTapLink(phone: string | undefined, origem: BotOrigem): Promise<string | undefined> {
  if (!phone) return undefined;
  try {
    const token = await wallet.createLink(phone);
    return token ? `${SITE_URL}/whatsapp/${token}?${oneTapQuery(origem)}` : undefined;
  } catch (error) {
    logError('Não consegui criar o link de um toque:', errorText(error));
    return undefined;
  }
}

/**
 * Quem não tem conta, quando a conta liberaria mais grátis hoje: as regras para o convite de criar a conta, que fica
 * no lugar da oferta de tirar o selo. undefined quando a conta não muda nada hoje.
 */
async function guestOffer(jid: string, phone: string | undefined): Promise<GuestOffer | undefined> {
  const unlock = await billing.unlockable(personKey(jid, phone));
  if (unlock <= 0) return undefined;
  return { guestPerDay: guestLimit(FREE_RULES), unlock, accountPerDay: accountLimit(FREE_RULES) };
}

/**
 * Aviso de que as grátis sem conta acabaram. O link (de um toque, para a Carteira) divide com o aviso de limite a vez
 * de uma a cada 24 horas: a mesma pessoa não recebe dois links no dia.
 */
async function guestNotice(
  jid: string, phone: string | undefined, offer: GuestOffer, moment: 'ultima' | 'bloqueado',
): Promise<{ text: string; withLink: boolean }> {
  if (!(await noCreditsNotice.take(personKey(jid, phone)))) return { text: guestShortText(offer, moment), withLink: false };
  const oneTap = await oneTapLink(phone, 'conta_gratis');
  return { text: guestLimitText(SITE_URL, offer, moment, oneTap), withLink: true };
}

/** O que o aviso de limite ofereceu: criar a conta (grátis a mais) ou comprar créditos. */
type Oferta = 'conta' | 'compra';

/**
 * Sem cota nem crédito: o aviso com o link no primeiro pedido em 24 horas, depois só o texto curto. Quem não tem
 * conta, e ganharia grátis com ela, ouve da conta; os outros, da compra. Devolve se o link foi e o que ofereceu.
 */
async function sayNoCredits(
  jid: string, phone: string | undefined, hasAccount: boolean,
): Promise<{ withLink: boolean; oferta: Oferta }> {
  const offer = hasAccount ? undefined : await guestOffer(jid, phone);
  if (offer) {
    const notice = await guestNotice(jid, phone, offer, 'bloqueado');
    await say(jid, notice.text);
    return { withLink: notice.withLink, oferta: 'conta' };
  }
  if (!(await noCreditsNotice.take(personKey(jid, phone)))) {
    await say(jid, NO_FREE_SHORT_TEXT);
    return { withLink: false, oferta: 'compra' };
  }
  const oneTap = hasAccount ? undefined : await oneTapLink(phone, 'limite_gratis');
  await say(jid, noCreditsText(SITE_URL, FREE_PER_DAY, hasAccount, FREE_RULES.accountExtra, oneTap));
  return { withLink: true, oferta: 'compra' };
}

/** Tem conta com o WhatsApp confirmado: a oferta do selo leva direto à compra, sem cadastro. */
function hasAccount(payer: Payer): boolean {
  return payer.kind === 'none' ? payer.hasAccount : !!payer.account;
}

let socket: WASocket;
let reconnectAttempt = 0;
let reconnectTimer: NodeJS.Timeout | undefined;
let stopping = false;

const handled = new Set<string>();
function firstTime(message: WAMessage): boolean {
  const id = `${message.key.remoteJid}|${message.key.id}`;
  if (handled.has(id)) return false;
  handled.add(id);
  if (handled.size > 2000) handled.delete(handled.values().next().value!);
  return true;
}

function messageText(content: proto.IMessage | undefined): string {
  return (content?.conversation ?? content?.extendedTextMessage?.text ?? '').trim();
}

/** Só conversas individuais. Grupos, status, canais e listas de transmissão ficam de fora. */
function isPrivateChat(jid: string | null | undefined): jid is string {
  return !!jid && (jid.endsWith('@s.whatsapp.net') || jid.endsWith('@lid'));
}

async function say(jid: string, text: string): Promise<void> {
  try {
    const sent = await socket.sendMessage(jid, { text });
    health.sent(sent?.key.id, jid);
  } catch (error) {
    health.failed(jid);
    logError('Não consegui responder:', errorText(error));
  }
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** `watermark`: com o selo do site, para quem não tem crédito. */
type Prepare = (watermark: boolean) => Promise<ConvertedSticker | undefined>;

async function cached(key: string, watermark: boolean, work: (selo?: string) => Promise<ConvertedSticker | undefined>) {
  const selo = watermark ? WATERMARK_FILE : undefined;
  const fullKey = selo ? `${key}|selo` : key;
  const hit = cache.get(fullKey);
  if (hit) return hit;
  const converted = await work(selo);
  if (converted) cache.set(fullKey, converted);
  return converted;
}

/** Figurinha publicada no site. */
const fromSite = (id: string): Prepare => (watermark) =>
  cached(id, watermark, async (selo) => {
    const source = await findSticker(id);
    if (!source) return undefined;
    return convertSticker(await downloadSource(source.url), STICKER_META, { watermark: selo });
  });

/** Figurinha de um pacote: a linha já veio na consulta do pacote. */
const fromPack = (source: StickerSource): Prepare => (watermark) =>
  cached(source.id, watermark, async (selo) =>
    convertSticker(await downloadSource(source.url), STICKER_META, { watermark: selo }));

/** Vídeo de TikTok, Instagram ou YouTube. */
const fromLink = ({ link, start }: LinkRequest): Prepare => (watermark) =>
  cached(`link|${start}|${link.url}`, watermark, async (selo) => {
    const video = await downloadFromLink(link, {
      maxBytes: MAX_LINK_BYTES,
      clip: { start, seconds: MAX_SECONDS },
      log: (message) => logError(`[${PLATFORM_NAME[link.platform]}] ${message}`),
    });
    return convertSticker(video.buffer, STICKER_META, { start: video.startApplied ? 0 : start, watermark: selo });
  });

/** De onde veio o pedido e quem pediu, para o registro de rastreio (trace.ts). */
type Trace = { requester: string; userId?: string; origin: Origin; detail: ChargeDetail; watermarked: boolean };

/**
 * Manda uma figurinha: com som quando dá, senão animada e muda (com o motivo em `notice`).
 * Cada envio leva um código de rastreio novo no EXIF, gravado em sticker_sends.
 */
async function sendSticker(
  jid: string, converted: ConvertedSticker, trace: Trace,
): Promise<{ withSound: boolean; notice?: string }> {
  const traceId = newTraceId();
  const sticker = { ...converted, sticker: addStickerMetadata(converted.sticker, { ...STICKER_META, packId: traceId }) };
  let withSound = false;
  let notice: string | undefined;
  if (sticker.audio) {
    try {
      const id = await sendSoundSticker(socket, jid, { sticker: sticker.sticker, audio: sticker.audio, durationMs: sticker.durationMs });
      health.sent(id, jid);
      withSound = true;
    } catch (error) {
      logError('Envio com som falhou:', errorText(error));
      notice = FALLBACK_TEXT;
    }
  } else {
    notice = SILENT_TEXT[sticker.silentReason ?? 'falhou'];
  }
  if (!withSound) {
    try {
      const sent = await socket.sendMessage(jid, { sticker: sticker.sticker, isAnimated: true, width: 512, height: 512 });
      health.sent(sent?.key.id, jid);
    } catch (error) {
      health.failed(jid);
      throw error;
    }
  }
  await traceLog
    .record({
      traceId,
      stickerId: trace.detail.stickerId,
      userId: trace.userId,
      requester: trace.requester,
      origin: trace.origin,
      note: trace.detail.note,
      watermarked: trace.watermarked,
    })
    .catch((error) => logError('Não consegui registrar o envio:', errorText(error)));
  return { withSound, notice };
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Pacote inteiro, uma figurinha por vez. Uma figurinha que falha não derruba as outras. */
async function deliverPack(jid: string, phone: string | undefined, packId: string): Promise<void> {
  const started = performance.now();
  // Eventos do meio do pacote esperam no fim, para o PostHog não atrasar a figurinha seguinte.
  const tracked: Promise<void>[] = [];
  try {
    const pack = await findPack(packId);
    if (!pack) {
      await say(jid, PACK_NOT_FOUND_TEXT);
      return;
    }
    const who = { person: personKey(jid, phone) };
    const available = await billing.available(personKey(jid, phone), phone);
    if (available.total === 0) {
      const blocked = await billing.payer(personKey(jid, phone), phone);
      const { withLink, oferta } = await sayNoCredits(jid, phone, available.hasAccount);
      await analytics.capture('limite_gratis_mostrado', { ...who, userId: accountId(blocked) }, {
        tinha_conta: available.hasAccount, pedido: 'pacote', momento: 'bloqueado', com_link: withLink, oferta,
      });
      return;
    }
    await say(jid, packStartText(pack.name, pack.stickers.length));
    let sent = 0;
    let short = false;
    let sealed: Payer | undefined;
    for (const [index, source] of pack.stickers.entries()) {
      if (stopping) break;
      const payer = await billing.payer(personKey(jid, phone), phone);
      if (payer.kind === 'none') {
        short = true;
        break;
      }
      await socket.sendPresenceUpdate('composing', jid).catch(() => undefined);
      try {
        const watermarked = needsWatermark(payer);
        const sticker = await fromPack(source)(watermarked);
        if (sticker) {
          const detail = { stickerId: source.id, note: `Pacote ${pack.name}` };
          const { withSound } = await sendSticker(jid, sticker, {
            requester: phone ?? jid, userId: payer.account?.userId,
            origin: 'pacote', detail, watermarked,
          });
          const charged = withSound ? await billing.charge(personKey(jid, phone), payer, detail) : undefined;
          sent++;
          if (watermarked) sealed = payer;
          const sentWho = { ...who, userId: payer.account?.userId };
          await afterDelivery(payer, phone, sentWho, withSound);
          tracked.push(analytics.capture('figurinha_enviada_bot', sentWho, {
            com_selo: watermarked, com_som: withSound, pagamento: paidWith(payer, withSound), origem: 'pacote',
          }));
          if (charged?.freeLeft === 0) {
            tracked.push(analytics.capture('limite_gratis_mostrado', sentWho, {
              tinha_conta: hasAccount(payer), pedido: 'pacote', momento: 'ultima',
            }));
          }
        }
      } catch (error) {
        logError('Figurinha do pacote falhou:', errorText(error));
      }
      if (index < pack.stickers.length - 1) await pause(PACK_GAP_MS);
    }
    // Sem conta, quando a conta liberaria mais hoje: no lugar da compra e da oferta do selo, o convite para a conta.
    const guest = available.hasAccount ? undefined : await guestOffer(jid, phone);
    const guestShort = short && guest ? await guestNotice(jid, phone, guest, 'bloqueado') : undefined;
    const shortWithLink = guestShort
      ? guestShort.withLink
      : short && (await noCreditsNotice.take(personKey(jid, phone)));
    const done = guestShort
      ? `Mandei ${sent} de ${pack.stickers.length} figurinhas.\n\n${guestShort.text}`
      : short
        ? packShortText(sent, pack.stickers.length, shortWithLink ? SITE_URL : undefined)
        : packDoneText(sent, pack.stickers.length);
    // Saiu alguma com selo: a oferta de tirar o selo vai no fim do pacote, se a pessoa ainda não a recebeu. Não vai
    // junto do link de limite, que já leva à compra, nem para quem ouve da conta.
    const offer =
      sealed && !guest && !shortWithLink && (await sealNotice.take(personKey(jid, phone))) ? sealed : undefined;
    const sealedOneTap = offer && !hasAccount(offer) ? await oneTapLink(phone, 'aviso_sem_selo') : undefined;
    await say(jid, offer ? `${done}\n\n${sealOfferText(SITE_URL, hasAccount(offer), sealedOneTap)}` : done);
    if (offer) {
      await analytics.capture('aviso_sem_selo_enviado', { ...who, userId: accountId(offer) }, { pedido: 'pacote' });
    }
    if (short) {
      const blocked = await billing.payer(personKey(jid, phone), phone);
      await analytics.capture('limite_gratis_mostrado', { ...who, userId: accountId(blocked) }, {
        tinha_conta: blocked.kind === 'none' ? blocked.hasAccount : available.hasAccount,
        pedido: 'pacote',
        momento: 'bloqueado',
        com_link: shortWithLink,
        oferta: guestShort ? 'conta' : 'compra',
      });
    }
    log(`pacote com ${sent}/${pack.stickers.length} figurinhas em ${((performance.now() - started) / 1000).toFixed(1)} s`);
  } catch (error) {
    logError('Pacote falhou:', errorText(error));
    await say(jid, ERROR_TEXT);
  } finally {
    await Promise.all(tracked);
    await socket.sendPresenceUpdate('paused', jid).catch(() => undefined);
  }
}

async function deliver(
  jid: string, phone: string | undefined, prepare: Prepare, detail: ChargeDetail, origin: Origin,
): Promise<void> {
  const started = performance.now();
  try {
    // Confere antes de converter, para não gastar ffmpeg com quem não tem cota nem crédito.
    const payer = await billing.payer(personKey(jid, phone), phone);
    const who = { person: personKey(jid, phone), userId: accountId(payer) };
    if (payer.kind === 'none') {
      const { withLink, oferta } = await sayNoCredits(jid, phone, payer.hasAccount);
      await analytics.capture('limite_gratis_mostrado', who, {
        tinha_conta: payer.hasAccount, pedido: origin, momento: 'bloqueado', com_link: withLink, oferta,
      });
      return;
    }
    await socket.sendPresenceUpdate('composing', jid).catch(() => undefined);
    const watermarked = needsWatermark(payer);
    const sticker = await prepare(watermarked);
    if (!sticker) {
      await say(jid, NOT_FOUND_TEXT);
      return;
    }
    const { withSound, notice } = await sendSticker(jid, sticker, {
      requester: phone ?? jid, userId: payer.account?.userId, origin, detail, watermarked,
    });
    // Só cobra o que chegou com som. A versão muda sai de graça.
    const charged = withSound ? await billing.charge(personKey(jid, phone), payer, detail) : undefined;
    // Sem conta, quando a conta liberaria mais hoje: o convite para a conta fica no lugar da oferta do selo e, na
    // última grátis, no lugar da linha "Essa foi a última".
    const guest = hasAccount(payer) ? undefined : await guestOffer(jid, phone);
    const guestOut = guest && charged?.freeLeft === 0 ? await guestNotice(jid, phone, guest, 'ultima') : undefined;
    const usage = guestOut?.text ?? (charged ? usageText(charged) : undefined);
    const reply = notice ?? (usage ? `${SENT_TEXT}\n\n${usage}` : SENT_TEXT);
    // Com selo: a oferta de tirar o selo vai junto, na mesma mensagem, só na primeira vez desta pessoa.
    const offer = watermarked && !guest && (await sealNotice.take(personKey(jid, phone)));
    const oneTap = offer && !hasAccount(payer) ? await oneTapLink(phone, 'aviso_sem_selo') : undefined;
    await say(jid, offer ? `${reply}\n\n${sealOfferText(SITE_URL, hasAccount(payer), oneTap)}` : reply);
    await analytics.capture('figurinha_enviada_bot', who, {
      com_selo: watermarked, com_som: withSound, pagamento: paidWith(payer, withSound), origem: origin,
    });
    if (offer) await analytics.capture('aviso_sem_selo_enviado', who, { pedido: origin });
    if (charged?.freeLeft === 0) {
      await analytics.capture('limite_gratis_mostrado', who, {
        tinha_conta: hasAccount(payer), pedido: origin, momento: 'ultima', com_link: guestOut?.withLink ?? false,
        oferta: guestOut ? 'conta' : 'compra',
      });
    }
    await afterDelivery(payer, phone, who, withSound);
    log(`figurinha ${withSound ? 'com som' : 'sem som'} em ${((performance.now() - started) / 1000).toFixed(1)} s`);
  } catch (error) {
    logError('Pedido falhou:', errorText(error));
    await say(
      jid,
      error instanceof LinkError
        ? error.message
        : error instanceof ConversionError
          ? `Não consegui preparar a figurinha: ${error.message}`
          : ERROR_TEXT,
    );
  } finally {
    await socket.sendPresenceUpdate('paused', jid).catch(() => undefined);
  }
}

/** Confirma o WhatsApp na conta do site com o código gerado na Carteira. */
async function confirmPhone(jid: string, phone: string | undefined, code: string): Promise<void> {
  if (!(await confirmLimiter.take(personKey(jid, phone)))) {
    if (limitNotice.take(jid)) await say(jid, PHONE_LIMIT_TEXT);
    return;
  }
  if (!phone) {
    await say(jid, PHONE_UNKNOWN_TEXT);
    return;
  }
  try {
    const account = await wallet.confirmPhone(phone, code);
    await say(jid, account ? phoneConfirmedText(account.name, account.email, SITE_URL, accountLimit(FREE_RULES) - guestLimit(FREE_RULES)) : PHONE_NOT_CONFIRMED_TEXT);
    if (account) await analytics.capture('whatsapp_confirmado', { userId: account.userId, person: personKey(jid, phone) });
  } catch (error) {
    logError('Não consegui confirmar o WhatsApp:', errorText(error));
    await say(jid, ERROR_TEXT);
  }
}

/** DEBUG=true: registra como cada mensagem chegou, sem número nem texto. */
const DEBUG = process.env.DEBUG === 'true';

function logArrival(type: string, message: WAMessage): void {
  const content = normalizeMessageContent(message.message);
  const kinds = content ? Object.keys(content).filter((k) => k !== 'messageContextInfo').join(',') : '(vazio)';
  const raw = message.message ? Object.keys(message.message).join(',') : '(sem message)';
  const age = message.messageTimestamp ? Math.round(Date.now() / 1000 - Number(message.messageTimestamp)) : '?';
  const hasCode = !!parseStickerCode(messageText(content)) || !!parsePackCode(messageText(content));
  const hasLink = !!parseLinkRequest(messageText(content));
  log(
    `[chegou] upsert=${type} chat=@${message.key.remoteJid?.split('@')[1] ?? '?'} deMim=${!!message.key.fromMe}` +
      ` bruto=${raw} conteúdo=${kinds}${message.messageStubType ? ` stub=${message.messageStubType}` : ''}` +
      ` idade=${age}s código=${hasCode ? 'sim' : 'não'} link=${hasLink ? 'sim' : 'não'}`,
  );
}

async function onMessage(message: WAMessage): Promise<void> {
  const jid = message.key.remoteJid;
  if (!message.message || message.key.fromMe || !isPrivateChat(jid)) return;
  const sentAt = Number(message.messageTimestamp ?? 0);
  if (sentAt && Date.now() / 1000 - sentAt > MAX_AGE_SECONDS) return;
  if (!firstTime(message)) return;

  const text = messageText(normalizeMessageContent(message.message));
  const phone = phoneFromJid(jid, message.key.remoteJidAlt);
  /** A mesma pessoa nos dois números, para os limites compartilhados e a cota grátis. */
  const who = personKey(jid, phone);
  const phoneCode = parsePhoneCode(text);
  if (phoneCode) {
    await confirmPhone(jid, phone, phoneCode);
    return;
  }
  const packId = parsePackCode(text);
  if (packId) {
    if (!(await packLimiter.take(who)) || !(await dailyPackLimiter.take(who)) || !botHourLimiter.take(ALL)) {
      if (limitNotice.take(jid)) await say(jid, PACK_LIMIT_TEXT);
      return;
    }
    const result = queue.add(jid, () => deliverPack(jid, phone, packId));
    if (result === 'full') await say(jid, BUSY_TEXT);
    else if (result === 'queued') await socket.sendMessage(jid, { react: { text: '⏳', key: message.key } }).catch(() => undefined);
    return;
  }
  const id = parseStickerCode(text);
  // Pedido vindo do botão do site: os eventos desta pessoa, sem conta, passam a cair no navegador dela no PostHog.
  const ref = id ? parseStickerRef(text) : undefined;
  if (ref) {
    const siteId = await findRef(ref);
    if (siteId) analytics.linkSite(who, siteId);
  }
  const linkRequest = id ? undefined : parseLinkRequest(text);
  if (linkRequest && 'error' in linkRequest) {
    await say(jid, linkRequest.error);
    return;
  }
  const prepare = id ? fromSite(id) : linkRequest ? fromLink(linkRequest) : undefined;
  // Sem código FIG-/PACOTE- nem link de vídeo: conversa comum, o bot fica quieto.
  if (!prepare) return;
  if (!(await stickerLimiter.take(who)) || !(await dailyStickerLimiter.take(who)) || !botHourLimiter.take(ALL)) {
    if (limitNotice.take(jid)) await say(jid, LIMIT_TEXT);
    return;
  }
  const detail: ChargeDetail = id
    ? { stickerId: id }
    : linkRequest
      ? { note: `Link do ${PLATFORM_NAME[linkRequest.link.platform]}` }
      : {};
  const result = queue.add(jid, () => deliver(jid, phone, prepare, detail, id ? 'site' : 'link'));
  if (result === 'full') await say(jid, BUSY_TEXT);
  else if (result === 'queued' && linkRequest)
    await socket.sendMessage(jid, { react: { text: '⏳', key: message.key } }).catch(() => undefined);
}

/**
 * Ao conectar, o WhatsApp entrega o que ficou pendente em lotes, e só manda o próximo lote quando
 * o aparelho pede. O Baileys pede um lote de 100 e para: num número com muita conversa, a fila não
 * acaba e as mensagens novas ficam presas atrás dela. Aqui o bot continua pedindo até a fila zerar.
 */
function catchUpOffline(current: WASocket): void {
  let timer: NodeJS.Timeout | undefined;
  let requests = 0;
  const stop = () => {
    clearInterval(timer);
    timer = undefined;
  };
  current.ws.on('CB:ib,,offline_preview', () => {
    stop();
    requests = 0;
    timer = setInterval(() => {
      if (socket !== current || ++requests > 200) return stop();
      current
        .sendNode({ tag: 'ib', attrs: {}, content: [{ tag: 'offline_batch', attrs: { count: '100' } }] })
        .catch(stop);
    }, 2_000);
  });
  current.ws.on('CB:ib,,offline', (node: Parameters<typeof getBinaryNodeChild>[0]) => {
    stop();
    const count = getBinaryNodeChild(node, 'offline')?.attrs.count;
    log(`Pendências em dia${count ? ` (${count} mensagens e avisos)` : ''}. Pronto para pedidos.`);
  });
}

function parseWaVersion(value: string | undefined): [number, number, number] | undefined {
  const parts = value?.trim().split('.').map(Number);
  return parts?.length === 3 && parts.every((n) => Number.isInteger(n) && n >= 0)
    ? (parts as [number, number, number])
    : undefined;
}

// Última versão que funcionou. A do Baileys envelhece e o WhatsApp recusa com 405.
const FALLBACK_WA_VERSION: [number, number, number] = [2, 3000, 1056722174];
let fetchedVersion: [number, number, number] | undefined;

/** WA_VERSION, senão a versão atual buscada uma vez por processo, senão FALLBACK_WA_VERSION. */
async function waVersion(): Promise<{ version: [number, number, number]; source: string }> {
  const pinned = parseWaVersion(process.env.WA_VERSION);
  if (pinned) return { version: pinned, source: 'WA_VERSION' };
  if (fetchedVersion) return { version: fetchedVersion, source: 'atual' };
  const latest = await fetchLatestWaWebVersion({ signal: AbortSignal.timeout(10_000) }).catch((error: unknown) => ({
    version: undefined,
    error,
  }));
  if (!latest.error && latest.version) {
    fetchedVersion = latest.version as [number, number, number];
    return { version: fetchedVersion, source: 'atual' };
  }
  const reason = latest.error instanceof Error ? latest.error.message : JSON.stringify(latest.error);
  logError(`Não deu para buscar a versão do WhatsApp Web (${reason}). Usando a reserva; defina WA_VERSION se cair com 405.`);
  return { version: FALLBACK_WA_VERSION, source: 'reserva' };
}

async function connect(): Promise<void> {
  await mkdir(AUTH_DIR, { recursive: true });
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version, source } = await waVersion();
  log(`WhatsApp Web ${version.join('.')} (${source})`);
  const current = makeWASocket({
    auth: state,
    version,
    browser: Browsers.macOS('Desktop'),
    logger,
    markOnlineOnConnect: false,
    syncFullHistory: false,
    // Grupos, status e canais nem são decifrados: o bot só atende conversa individual.
    shouldIgnoreJid: (jid) => !!(isJidGroup(jid) || isJidBroadcast(jid) || isJidNewsletter(jid)),
  });
  socket = current;
  catchUpOffline(current);
  current.ev.on('creds.update', () => {
    saveCreds().catch((error) => logError('Não consegui salvar a sessão:', errorText(error)));
  });
  current.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      console.log('\nNo celular do número do Figurinhas com áudio: WhatsApp › Aparelhos conectados › Conectar um aparelho\n');
      QRCode.toString(qr, { type: 'terminal', small: true })
        .then((art) => console.log(art))
        .catch(() => {})
        .finally(() => console.log(`Texto do QR (se o desenho acima sair quebrado, gere o QR com este texto):\n${qr}\n`));
    }
    if (connection === 'open') {
      reconnectAttempt = 0;
      heartbeat.start();
      log(`Bot conectado (prioridade ${BOT_PRIORITY}).`);
    }
    if (connection === 'close' && !stopping && socket === current) {
      heartbeat.stop();
      const status = (lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;
      if (status === DisconnectReason.loggedOut) {
        logError(`O celular desconectou o bot. Apague "${AUTH_DIR}" e rode de novo para gerar outro QR.`);
        process.exit(1);
      }
      if (status === DisconnectReason.connectionReplaced) {
        logError('Outra cópia do bot abriu esta sessão. Deixe só uma rodando.');
        process.exit(1);
      }
      if (status === DisconnectReason.forbidden) {
        logError('O WhatsApp recusou a conexão (403). O número pode ter sido bloqueado.');
        process.exit(1);
      }
      const delay =
        status === DisconnectReason.restartRequired ? 500 : Math.min(60_000, 1000 * 2 ** Math.min(reconnectAttempt++, 6));
      log(`Conexão caiu (código ${status ?? '?'}). Tentando de novo em ${(delay / 1000).toFixed(1)} s.`);
      clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(() => {
        connect().catch((error) => logError('Falha ao reconectar:', errorText(error)));
      }, delay);
    }
  });
  // Recibos de entrega das respostas do bot: mostram que o número está entregando (send-health.ts).
  current.ev.on('messages.update', (updates) => {
    for (const { key, update } of updates) {
      if (!key.fromMe || update.status == null) continue;
      if (update.status >= DELIVERY_ACK) health.delivered(key.id);
      else if (update.status === MESSAGE_ERROR)
        health.rejected(key.id, (update.messageStubParameters ?? []).includes(ACCOUNT_RESTRICTED_TEXT));
    }
  });
  current.ev.on('messages.upsert', ({ messages, type }) => {
    for (const message of messages) {
      if (DEBUG) logArrival(type, message);
      // "append" é o que ficou pendente enquanto o bot estava fora; o limite de idade descarta o antigo.
      if (type !== 'notify' && type !== 'append') continue;
      onMessage(message).catch((error) => logError('Erro ao ler mensagem:', errorText(error)));
    }
  });
}

async function shutdown(signal: string): Promise<void> {
  if (stopping) return;
  stopping = true;
  log(`${signal}: terminando o pedido em andamento antes de sair.`);
  clearTimeout(reconnectTimer);
  heartbeat.stop();
  health.stop();
  await Promise.race([queue.idle(), new Promise((resolve) => setTimeout(resolve, 15_000))]);
  socket?.end(undefined);
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('unhandledRejection', (error) => logError('Erro não tratado:', errorText(error)));

const problems = await checkTools();
if (process.env.WATERMARK !== 'off' && WATERMARK_FILE && !existsSync(WATERMARK_FILE))
  problems.push(`O selo não foi encontrado em "${WATERMARK_FILE}" (ou defina WATERMARK=off).`);
if (problems.length) {
  console.error('O bot não pode começar:\n- ' + problems.join('\n- '));
  process.exit(1);
}
// Limpa os pedidos com mais de 2 dias da tabela de limites compartilhados.
setInterval(() => void hits.prune().catch((error) => logError('Limpeza dos limites falhou:', errorText(error))), 60 * 60_000).unref();
await connect();
