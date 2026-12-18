/** Leitura do pedido e limites. Sem dependências do WhatsApp, para testar isolado. */
import { findLink, youtubeStart, type FoundLink } from './link-download.ts';

const CODE = /\bFIG-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/i;

/** Id da figurinha no texto "… FIG-<uuid>", ou undefined. */
export function parseStickerCode(text: string): string | undefined {
  return CODE.exec(text)?.[1]?.toLowerCase();
}

const REF = /\bFIG-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\s+#([a-z0-9]{8})\b/i;

/**
 * Código curto depois do código da figurinha ("FIG-<uuid> #abc12345"), que o site põe no botão do WhatsApp para
 * ligar o pedido ao navegador no PostHog (lib/bot-ref.ts no site). Undefined quando não veio.
 */
export function parseStickerRef(text: string): string | undefined {
  return REF.exec(text)?.[1]?.toLowerCase();
}

const PACK_CODE = /\bPACOTE-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/i;

/** Id do pacote no texto "… PACOTE-<uuid>", ou undefined. */
export function parsePackCode(text: string): string | undefined {
  return PACK_CODE.exec(text)?.[1]?.toLowerCase();
}

const CARD_CODE = /\bPACOTE-([A-HJKMNP-Z2-9]{10})\b/i;

/** Código do cartão de Natal no texto "… PACOTE-<10 letras>", ou undefined. O de pacote comum é um uuid, com hífens. */
export function parseCardCode(text: string): string | undefined {
  return CARD_CODE.exec(text)?.[1]?.toUpperCase();
}

export const CARD_NOT_FOUND_TEXT = 'Não achei esse cartão. Confira o link que você recebeu.';

export function cardStartText(sender: string, count: number): string {
  return `${sender} te mandou um presente de Natal 🎁 São ${count} figurinhas com som, já estou enviando.`;
}

export function cardDoneText(signUpUrl: string): string {
  return `Pronto! Toque no 🔊 para ouvir. Quer fazer um cartão também? ${signUpUrl}`;
}

const PHONE_CODE = /\bCONFIRMAR-([A-HJ-KM-NP-Z2-9]{10})\b/i;

/** Código de confirmação do WhatsApp gerado no site ("… CONFIRMAR-ABCD234XYZ"), ou undefined. */
export function parsePhoneCode(text: string): string | undefined {
  return PHONE_CODE.exec(text)?.[1]?.toUpperCase();
}

const LOGIN_CODE = /\bENTRAR-([A-HJ-KM-NP-Z2-9]{10})\b/i;

/** Código de entrada gerado no site ("… ENTRAR-ABCD234XYZ"), ou undefined. */
export function parseLoginCode(text: string): string | undefined {
  return LOGIN_CODE.exec(text)?.[1]?.toUpperCase();
}

export function loginLinkText(url: string): string {
  return `Tudo certo! Toque para entrar no site: ${url}\n\nO link vale 30 minutos e funciona uma vez. Se não foi você que pediu, ignore e não toque.`;
}

export const LOGIN_MISMATCH_TEXT =
  'O número digitado no site não é este WhatsApp. Volte ao site, corrija o número e envie o novo código. Se não foi você que pediu, ignore.';
export const LOGIN_EXPIRED_TEXT = 'Esse código venceu (vale 30 minutos) ou já foi usado. Volte ao site e gere outro.';

export function loginUnknownText(site: string): string {
  return `Não consegui ver o número deste WhatsApp, então não dá para entrar por aqui. Crie a conta com e-mail: ${site}/cadastro`;
}

export function phoneConfirmedText(name: string, email: string, site: string, perDay: number): string {
  // Conta criada pelo WhatsApp ainda não tem nome nem e-mail de verdade.
  const first = name === 'Sem nome' ? 'tudo certo' : name.trim().split(/\s+/)[0] || 'tudo certo';
  return `Pronto, ${first}! Este WhatsApp agora está confirmado ${email ? `na conta ${email}` : 'na sua conta'}. Aqui você tem ${sends(perDay)} por dia, com marca d'água; com créditos, elas saem sem marca. Sua conta: ${site}/carteira`;
}

export const PHONE_NOT_CONFIRMED_TEXT =
  'Não consegui confirmar. O código expirou (vale 30 minutos) ou o celular cadastrado na conta não é este WhatsApp. Confira o celular na Carteira do site e gere outro código.';
export const PHONE_UNKNOWN_TEXT =
  'Não consegui ver o número deste WhatsApp para confirmar. Tente de novo pelo app do WhatsApp no celular.';
export const PHONE_LIMIT_TEXT = 'Muitas tentativas de confirmação. Espera uns minutos e tenta de novo.';

/** "42", "42s", "0:42", "1:02:03", "0:42.5" → segundos. */
export function parseTime(token: string): number | undefined {
  const t = token.trim().toLowerCase();
  if (/^\d+(?:[.,]\d+)?s?$/.test(t)) return Number(t.replace(/s$/, '').replace(',', '.'));
  if (!/^\d{1,2}(?::\d{1,2}){1,2}(?:[.,]\d+)?$/.test(t)) return undefined;
  const parts = t.replace(',', '.').split(':').map(Number);
  if (parts.slice(1).some((p) => p >= 60)) return undefined;
  return parts.reduce((total, part) => total * 60 + part, 0);
}

export type LinkRequest = { link: FoundLink; start: number };

/**
 * Pedido por link: "https://tiktok.com/… " com início opcional ("0:42" ou "42s") em qualquer
 * lugar do texto. Sem tempo, vale o ?t= do YouTube ou o começo do vídeo.
 */
export function parseLinkRequest(text: string): LinkRequest | { error: string } | undefined {
  const link = findLink(text);
  if (!link) return undefined;
  const rest = text.replace(link.url, ' ');
  const token = rest.split(/\s+/).find((t) => /^\d[\d:.,]*s?$/i.test(t));
  if (!token) return { link, start: link.platform === 'youtube' ? (youtubeStart(link.url) ?? 0) : 0 };
  const start = parseTime(token);
  if (start === undefined) return { error: `Não entendi o tempo "${token}". Mande assim: *0:42 <link>*.` };
  return { link, start };
}

export const SENT_TEXT =
  'Pronto! Toque no 🔊 para ouvir. Para guardar, toque na figurinha e escolha *Adicionar às favoritas*.';

export const SILENT_TEXT: Record<'sem-audio' | 'mudo' | 'falhou', string> = {
  'sem-audio': 'Esse vídeo não tem áudio, então mandei a figurinha sem som.',
  mudo: 'O áudio dessa figurinha está mudo, então mandei sem som.',
  falhou: 'Não consegui preparar o áudio, então mandei a figurinha sem som.',
};

export const FALLBACK_TEXT = 'O WhatsApp recusou a versão com som, então mandei a figurinha sem som.';
export const PACK_NOT_FOUND_TEXT = 'Não achei esse pacote, ou ele está vazio. Confira no site em *Meus pacotes*.';
export const PACK_LIMIT_TEXT = 'Você pediu muitos pacotes seguidos. Espera uns minutos e tenta de novo.';

export function packStartText(name: string, count: number): string {
  return `Mandando o pacote *${name}*: ${count === 1 ? '1 figurinha' : `${count} figurinhas`}. Pode levar um tempinho.`;
}

export function packDoneText(sent: number, total: number): string {
  if (sent === total) {
    return 'Pacote completo! Toque no 🔊 para ouvir. Para guardar, toque na figurinha e escolha *Adicionar às favoritas*.';
  }
  return `Mandei ${sent} de ${total} figurinhas. As outras não carregaram agora: tente o pacote de novo daqui a pouco.`;
}

export const NOT_FOUND_TEXT = 'Não achei essa figurinha. Ela pode ter sido removida. Escolha outra no site.';
export const BUSY_TEXT = 'Estou com muitos pedidos agora. Tenta de novo em um minuto.';
export const LIMIT_TEXT = 'Você pediu muitas figurinhas seguidas. Espera uns minutos e tenta de novo.';
export const ERROR_TEXT = 'Algo deu errado ao preparar a figurinha. Tenta de novo daqui a pouco.';

/**
 * Janela deslizante em memória por chave. A chave é o chat; nada é gravado em disco.
 */
export class SenderLimiter {
  private readonly hits = new Map<string, number[]>();
  constructor(
    private readonly max: number,
    private readonly windowMs: number,
  ) {}

  take(key: string, now = Date.now()): boolean {
    const since = now - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((t) => t > since);
    if (recent.length >= this.max) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 5_000) this.prune(now);
    return true;
  }

  private prune(now: number): void {
    const since = now - this.windowMs;
    for (const [key, times] of this.hits) if (!times.some((t) => t > since)) this.hits.delete(key);
  }
}

/** Cache LRU simples por id. */
export class LruCache<V> {
  private readonly map = new Map<string, V>();
  constructor(private readonly max: number) {}

  get(key: string): V | undefined {
    const value = this.map.get(key);
    if (value === undefined) return undefined;
    this.map.delete(key);
    this.map.set(key, value);
    return value;
  }

  set(key: string, value: V): void {
    this.map.delete(key);
    this.map.set(key, value);
    while (this.map.size > this.max) this.map.delete(this.map.keys().next().value!);
  }
}

/** Fila com um trabalho por vez e um pedido pendente por chat. Com `priority` (quem tem plano), passa na frente. */
export class JobQueue {
  private readonly owners = new Set<string>();
  private readonly waiting: { owner: string; priority: boolean; job: () => Promise<void> }[] = [];
  private running: Promise<void> | undefined;
  constructor(private readonly maxPending: number) {}

  add(owner: string, job: () => Promise<void>, priority = false): 'queued' | 'full' | 'duplicate' {
    if (this.owners.has(owner)) return 'duplicate';
    if (this.owners.size >= this.maxPending) return 'full';
    this.owners.add(owner);
    // Atrás de quem também tem plano, na frente dos outros.
    const at = priority ? this.waiting.findIndex((item) => !item.priority) : -1;
    this.waiting.splice(at < 0 ? this.waiting.length : at, 0, { owner, priority, job });
    this.running ??= this.drain();
    return 'queued';
  }

  idle(): Promise<void> {
    return this.running ?? Promise.resolve();
  }

  private async drain(): Promise<void> {
    // Começa na próxima volta, para pedidos que chegam juntos já serem ordenados.
    await Promise.resolve();
    for (let next = this.waiting.shift(); next; next = this.waiting.shift()) {
      try {
        await next.job();
      } catch {
        // Cada trabalho trata o próprio erro; a fila segue.
      } finally {
        this.owners.delete(next.owner);
      }
    }
    this.running = undefined;
  }
}

/** Qual mensagem do bot trouxe a pessoa. O site lê `origem` e o PostHog lê o UTM no $pageview. */
export type BotOrigem =
  | 'aviso_sem_selo' | 'limite_envio' | 'limite_link' | 'pacote' | 'creditos_esgotados' | 'plano_vencendo'
  | 'conta_gratis' | 'bot';

/** Ponto da oferta, como o site e o PostHog chamam. */
export function offerPoint(origem: BotOrigem): 'limite_envio' | 'limite_link' | 'pacote' | 'perfil' {
  if (origem === 'limite_link' || origem === 'pacote') return origem;
  return origem === 'plano_vencendo' || origem === 'bot' || origem === 'aviso_sem_selo' ? 'perfil' : 'limite_envio';
}

export function planQuery(origem: BotOrigem): string {
  return new URLSearchParams({
    de: 'bot',
    origem,
    ponto: offerPoint(origem),
    utm_source: 'whatsapp_bot',
    utm_medium: 'bot',
    utm_campaign: origem,
  }).toString();
}

/** Query do link de um toque. Sem `de`: isso é da tela do plano, para onde o site redireciona. */
export function oneTapQuery(origem: BotOrigem): string {
  return new URLSearchParams({
    origem,
    utm_source: 'whatsapp_bot',
    utm_medium: 'bot',
    utm_campaign: origem,
  }).toString();
}

/** Tela do plano: só para o aviso de vencimento de quem assinou antes de o plano sair da venda (17/12). */
export function planLink(site: string, origem: BotOrigem = 'bot'): string {
  return `${site}/plano?${planQuery(origem)}`;
}

/** Query da compra de créditos. Igual a creditsSearch de lib/bot-attribution.ts do site. */
export function creditsQuery(origem: BotOrigem): string {
  return new URLSearchParams({
    de: 'bot',
    origem,
    utm_source: 'whatsapp_bot',
    utm_medium: 'bot',
    utm_campaign: origem,
  }).toString();
}

/** Compra de créditos. */
export function creditsLink(site: string, origem: BotOrigem = 'bot'): string {
  return `${site}/creditos?${creditsQuery(origem)}`;
}

/** Cadastro que volta direto para a compra de créditos, com a mesma origem. */
export function signUpLink(site: string, origem: BotOrigem = 'bot'): string {
  return `${site}/cadastro?volta=${encodeURIComponent(`/creditos?${creditsQuery(origem)}`)}`;
}

/** O menor pacote, como as mensagens falam dele. Igual a cheapestOfferLabel de lib/credit-packages.ts do site. */
export const CREDITS_OFFER = '30 créditos por R$ 4,99';

/** Cadastro que volta para a Carteira: para quem cria a conta pelos envios grátis, não para comprar. */
export function accountLink(site: string, origem: BotOrigem = 'conta_gratis'): string {
  return `${site}/cadastro?volta=${encodeURIComponent(`/carteira?${oneTapQuery(origem)}`)}`;
}

function sends(count: number): string {
  return count === 1 ? '1 envio grátis' : `${count} envios grátis`;
}

/** As regras do dia para quem ainda não tem conta: sem conta, quantos a conta libera hoje e por dia. */
export type GuestOffer = { guestPerDay: number; unlock: number; accountPerDay: number };

/** O que acabou: o envio de figurinhas ou a criação por link. */
export type Limit = 'envio' | 'link';

/** Primeira linha para quem não tem conta e gastou a cota de hoje: logo depois da última, ou num pedido a mais. */
function guestOutText(offer: GuestOffer, moment: 'ultima' | 'bloqueado', limit: Limit): string {
  // Sem conta não há envio (17/12): o primeiro pedido já cai aqui.
  if (offer.guestPerDay === 0) {
    return limit === 'link' ? 'Para criar por link aqui, crie sua conta grátis.' : 'Para receber figurinhas aqui, crie sua conta grátis.';
  }
  const what = limit === 'link' ? 'criação por link' : 'envio grátis';
  const whats = limit === 'link' ? 'criações por link' : 'envios grátis';
  const count = offer.guestPerDay === 1 ? `é 1 ${what}` : `são ${offer.guestPerDay} ${whats}`;
  if (moment === 'ultima') return `Esse foi o seu último ${what} de hoje: sem conta, ${count} por dia.`;
  const rest = offer.guestPerDay === 1 ? 'e hoje já foi' : 'e os de hoje já foram';
  return `Sem conta, ${count} por dia, ${rest}.`;
}

/**
 * Quem não tem conta gastou a cota de hoje, e a conta libera mais: o convite para criar a conta, no lugar da oferta do
 * plano. Leva o link, então vai no máximo uma vez a cada 24 horas; nas outras vezes, guestShortText.
 */
export function guestLimitText(
  site: string, offer: GuestOffer, moment: 'ultima' | 'bloqueado', oneTap?: string, limit: Limit = 'envio',
): string {
  const gain =
    offer.guestPerDay === 0
      ? `receba ${sends(offer.accountPerDay)} por dia, com marca d'água. Para mandar sem marca: ${CREDITS_OFFER}`
      : `libere mais ${offer.unlock} hoje, sem pagar nada. Com conta, são ${offer.accountPerDay} por dia, com marca d'água`;
  const how = oneTap
    ? `Crie sua conta com *este WhatsApp* e ${gain}. Este link já vem com o seu número e confirma este WhatsApp, sem código (vale 30 minutos): ${oneTap}\n\nJá tem conta? Use o mesmo link e toque em *Entrar*.`
    : `Crie sua conta com *este número de WhatsApp* e ${gain}: ${accountLink(site)}\n\nJá tem conta? Confirme este WhatsApp na Carteira do site: ${site}/carteira`;
  return `${guestOutText(offer, moment, limit)}\n\n${how}`;
}

/** O mesmo aviso sem link, quando o link já foi nas últimas 24 horas. */
export function guestShortText(offer: GuestOffer, moment: 'ultima' | 'bloqueado', limit: Limit = 'envio'): string {
  if (offer.guestPerDay === 0) return `${guestOutText(offer, moment, limit)} Com conta neste WhatsApp, você recebe ${sends(offer.accountPerDay)} por dia.`;
  return `${guestOutText(offer, moment, limit)} Com conta neste WhatsApp, são ${offer.accountPerDay} por dia. Senão, amanhã tem mais.`;
}

/** Cota de envio do dia acabou: a oferta de créditos. `link`: o da compra (ou o de um toque, para quem não tem conta). */
export function sendLimitText(link: string): string {
  return `Seus envios grátis de hoje acabaram. Amanhã tem mais, ou mande agora sem marca d'água com créditos: ${CREDITS_OFFER} no Pix. ${link}`;
}

/**
 * Sem cota nem crédito, de novo no mesmo dia: o link já foi no primeiro aviso, então vai só isto. Repetir o link a
 * cada pedido parece disparo em massa e ajuda o WhatsApp a bloquear o número do bot.
 */
export const SEND_LIMIT_SHORT_TEXT = 'Seus envios grátis de hoje acabaram. Amanhã tem mais.';

/** Teto de uso justo do plano. Sem o número: o plano é divulgado como ilimitado. */
export const FAIR_USE_TEXT = 'Você chegou ao uso justo de hoje. Amanhã tem mais.';

/** Cota de criação por link acabou. Enviar o vídeo da galeria é pelo site, e não tem limite. */
export function linkLimitText(site: string, link?: string): string {
  const text = `Você usou suas criações por link de hoje. Amanhã tem mais, ou crie agora enviando o vídeo da galeria, que não tem limite: ${site}/criar`;
  return link ? `${text}\n\nCom créditos, suas figurinhas saem sem marca d'água: ${link}` : text;
}

export function packOfferText(link?: string): string {
  const text = 'Pacotes usam créditos: 1 por figurinha, todas sem marca d\'água.';
  return link ? `${text} Compre (${CREDITS_OFFER}) e peça o pacote de novo: ${link}` : text;
}

export function creditsGoneText(link: string): string {
  return `Seus créditos acabaram. As próximas saem com marca d'água, nos envios grátis do dia. Para continuar sem marca: ${link}`;
}

/**
 * Marca d'água: todo envio grátis sai com ela. A oferta vai uma vez por pessoa, para sempre (bot_notices), na primeira
 * figurinha que sai com marca. Quem tem conta vai direto à compra; quem não tem, pelo link de um toque.
 */
export function sealOfferText(site: string, hasAccount: boolean, oneTap?: string): string {
  const link = hasAccount ? creditsLink(site, 'aviso_sem_selo') : (oneTap ?? signUpLink(site, 'aviso_sem_selo'));
  return `Sua figurinha foi com marca d'água. Para mandar sem marca, leve ${CREDITS_OFFER} no Pix: ${link}`;
}

export function planExpiringText(site: string, days: number, date: string, over = false): string {
  const when = days <= 0 ? 'hoje' : days === 1 ? 'amanhã' : `em ${days} dias`;
  return `Seu Plano Ilimitado ${over ? 'venceu' : 'vence'} ${when} (${date}). Para continuar sem limite, renove: ${planLink(site, 'plano_vencendo')}`;
}

/** Linha que vai depois de "Pronto!", dizendo quanto sobrou. */
export function usageText(usage: { freeLeft?: number; balance?: number }): string | undefined {
  if (usage.balance !== undefined) return `Enviado com 1 crédito. Saldo: ${usage.balance}.`;
  if (usage.freeLeft !== undefined) {
    if (usage.freeLeft === 0) return 'Esse foi o último envio grátis de hoje.';
    return usage.freeLeft === 1 ? 'Hoje ainda tem 1 envio grátis.' : `Hoje ainda tem ${usage.freeLeft} envios grátis.`;
  }
  return undefined;
}

/**
 * Pacote que parou no meio. `link`: a tela do plano, só no primeiro aviso de limite do dia. `fairUse`: quem tem plano
 * chegou ao uso justo.
 */
export function packShortText(sent: number, total: number, link?: string, fairUse = false): string {
  const done = `Mandei ${sent} de ${total} figurinhas`;
  if (fairUse) return `${done}: você chegou ao uso justo de hoje. Peça o pacote de novo amanhã.`;
  return link
    ? `${done}: acabaram seus créditos. Para mandar o pacote inteiro, compre mais (${CREDITS_OFFER}): ${link}`
    : `${done}: acabaram seus créditos.`;
}
