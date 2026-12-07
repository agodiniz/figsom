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

const PHONE_CODE = /\bCONFIRMAR-([A-HJ-KM-NP-Z2-9]{10})\b/i;

/** Código de confirmação do WhatsApp gerado no site ("… CONFIRMAR-ABCD234XYZ"), ou undefined. */
export function parsePhoneCode(text: string): string | undefined {
  return PHONE_CODE.exec(text)?.[1]?.toUpperCase();
}

export function phoneConfirmedText(name: string, email: string, site: string, accountExtra = 0): string {
  const first = name.trim().split(/\s+/)[0] || 'tudo certo';
  const extra = accountExtra > 0 ? ` Agora você ganha *+${accountExtra} grátis por dia*.` : '';
  return `Pronto, ${first}! Este WhatsApp agora está confirmado na conta ${email}. Seus créditos e suas grátis do dia valem aqui.${extra} Convide amigos e ganhe mais. Saldo, extrato e convite: ${site}/carteira`;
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

/** Fila com um trabalho por vez e um pedido pendente por chat. */
export class JobQueue {
  private readonly owners = new Set<string>();
  private tail: Promise<void> = Promise.resolve();
  private pending = 0;
  constructor(private readonly maxPending: number) {}

  add(owner: string, job: () => Promise<void>): 'queued' | 'full' | 'duplicate' {
    if (this.owners.has(owner)) return 'duplicate';
    if (this.pending >= this.maxPending) return 'full';
    this.owners.add(owner);
    this.pending++;
    this.tail = this.tail
      .then(job)
      .catch(() => undefined)
      .finally(() => {
        this.owners.delete(owner);
        this.pending--;
      });
    return 'queued';
  }

  idle(): Promise<void> {
    return this.tail;
  }
}

/** Qual mensagem do bot trouxe a pessoa. O site lê `origem` e o PostHog lê o UTM no $pageview. */
export type BotOrigem = 'aviso_sem_selo' | 'limite_gratis' | 'pacote_incompleto' | 'conta_gratis' | 'bot';

/** `de=bot` continua primeiro: o site antigo já contava esse link. */
export function creditsQuery(origem: BotOrigem): string {
  return new URLSearchParams({
    de: 'bot',
    origem,
    utm_source: 'whatsapp',
    utm_medium: 'bot',
    utm_campaign: origem,
  }).toString();
}

/** Query do link de um toque. Sem `de`: isso é da página de créditos, para onde o site redireciona. */
export function oneTapQuery(origem: BotOrigem): string {
  return new URLSearchParams({
    origem,
    utm_source: 'whatsapp',
    utm_medium: 'bot',
    utm_campaign: origem,
  }).toString();
}

/** Link da compra a partir do bot: o site conta quem chegou por aqui (link_creditos_do_bot_aberto). */
export function creditsLink(site: string, origem: BotOrigem = 'bot'): string {
  return `${site}/creditos?${creditsQuery(origem)}`;
}

/** Cadastro que volta direto para a compra, com a mesma origem. */
export function signUpLink(site: string, origem: BotOrigem = 'bot'): string {
  return `${site}/cadastro?volta=${encodeURIComponent(`/creditos?${creditsQuery(origem)}`)}`;
}

/** Cadastro que volta para a Carteira: para quem cria a conta pelas grátis, não para comprar. */
export function accountLink(site: string, origem: BotOrigem = 'conta_gratis'): string {
  return `${site}/cadastro?volta=${encodeURIComponent(`/carteira?${oneTapQuery(origem)}`)}`;
}

/** Quantas grátis por dia, por extenso: "1 figurinha grátis", "3 figurinhas grátis". */
function freeCount(count: number): string {
  return count === 1 ? '1 figurinha grátis' : `${count} figurinhas grátis`;
}

/** As regras do dia para quem ainda não tem conta: quantas sem conta, quantas a conta libera hoje e por dia. */
export type GuestOffer = { guestPerDay: number; unlock: number; accountPerDay: number };

/** Primeira linha para quem não tem conta e gastou as grátis de hoje: logo depois da última, ou num pedido a mais. */
function guestOutText(offer: GuestOffer, moment: 'ultima' | 'bloqueado'): string {
  const rule = offer.guestPerDay === 1 ? 'sem conta, é 1 por dia' : `sem conta, são ${offer.guestPerDay} por dia`;
  if (moment === 'ultima') {
    return offer.guestPerDay === 1
      ? `Essa foi a sua figurinha grátis de hoje: ${rule}.`
      : `Essa foi a última figurinha grátis de hoje: ${rule}.`;
  }
  const rest = offer.guestPerDay === 1 ? 'e a de hoje já foi' : 'e as de hoje já foram';
  return `Sem conta, ${offer.guestPerDay === 1 ? 'é 1 figurinha grátis' : `são ${freeCount(offer.guestPerDay)}`} por dia, ${rest}.`;
}

/**
 * Quem não tem conta gastou as grátis de hoje, e a conta libera mais: o convite para criar a conta, no lugar da oferta
 * de tirar o selo. Leva o link, então vai no máximo uma vez a cada 24 horas (como o de noCreditsText); nas outras vezes,
 * guestShortText.
 */
export function guestLimitText(site: string, offer: GuestOffer, moment: 'ultima' | 'bloqueado', oneTap?: string): string {
  const gain = `libere mais ${offer.unlock} hoje, sem pagar nada. Com conta, são ${freeCount(offer.accountPerDay)} por dia`;
  const how = oneTap
    ? `Crie sua conta com *este WhatsApp* e ${gain}. Este link já vem com o seu número e confirma este WhatsApp, sem código (vale 30 minutos): ${oneTap}\n\nJá tem conta? Use o mesmo link e toque em *Entrar*.`
    : `Crie sua conta com *este número de WhatsApp* e ${gain}: ${accountLink(site)}\n\nJá tem conta? Confirme este WhatsApp na Carteira do site: ${site}/carteira`;
  return `${guestOutText(offer, moment)}\n\n${how}`;
}

/** O mesmo aviso sem link, quando o link já foi nas últimas 24 horas. */
export function guestShortText(offer: GuestOffer, moment: 'ultima' | 'bloqueado'): string {
  return `${guestOutText(offer, moment)} Com conta neste WhatsApp, são ${freeCount(offer.accountPerDay)} por dia. Senão, amanhã tem mais.`;
}

/**
 * Sem cota grátis nem crédito. Quem ainda não tem conta é mandado ao cadastro com este número (e ouve que ganha grátis
 * a mais confirmando o WhatsApp); quem tem, ouve do convite.
 */
export function noCreditsText(
  site: string,
  freePerDay: number,
  hasAccount: boolean,
  accountExtra = 0,
  /** Link de um toque (/whatsapp/<token>): cadastro com o número preenchido, ou entrar, e o WhatsApp já confirmado. */
  oneTap?: string,
): string {
  const free =
    freePerDay > 0
      ? `Suas ${freePerDay === 1 ? 'figurinha grátis' : `${freePerDay} figurinhas grátis`} com som de hoje acabaram. Amanhã tem mais.`
      : 'As figurinhas com som usam créditos.';
  const how = hasAccount
    ? `Para continuar agora, compre créditos (30 figurinhas por R$ 4,99). Com crédito, elas saem sem o selo: ${creditsLink(site, 'limite_gratis')}`
    : oneTap
      ? `Para continuar agora, crie sua conta e compre créditos (30 figurinhas por R$ 4,99). Com crédito, elas saem sem o selo. Este link já vem com o seu número e confirma este WhatsApp, sem código (vale 30 minutos): ${oneTap}\n\nJá tem conta? Use o mesmo link e toque em *Entrar*.`
      : `Para continuar agora, crie sua conta com *este número de WhatsApp* e compre créditos (30 figurinhas por R$ 4,99). Com crédito, elas saem sem o selo: ${signUpLink(site, 'limite_gratis')}\n\nJá tem conta? Confirme este WhatsApp na Carteira do site: ${site}/carteira`;
  const more = hasAccount
    ? `Convide amigos pela Carteira e ganhe mais grátis por dia: ${site}/carteira`
    : accountExtra > 0
      ? `Ou só crie a conta${oneTap ? ' por esse link' : ' e confirme este WhatsApp'} para ganhar *+${accountExtra} grátis por dia*, sem pagar nada.`
      : '';
  return more ? `${free}\n\n${how}\n\n${more}` : `${free}\n\n${how}`;
}

/**
 * Sem cota nem crédito, de novo no mesmo dia: o link já foi no primeiro aviso (noCreditsText), então vai só isto.
 * Repetir o link a cada pedido parece disparo em massa e ajuda o WhatsApp a bloquear o número do bot.
 */
export const NO_FREE_SHORT_TEXT = 'Suas figurinhas grátis com som de hoje acabaram. Amanhã tem mais.';

/**
 * Oferta de tirar o selo. Vai uma vez por pessoa, para sempre (bot_notices), na primeira figurinha que sai com ele. Quem tem conta vai direto à compra; quem não
 * tem, ao cadastro que volta para a compra.
 */
export function sealOfferText(site: string, hasAccount: boolean, oneTap?: string): string {
  return `Quer sem o selo? Com qualquer pacote de créditos (30 por R$ 4,99), todas as suas figurinhas saem sem selo: ${hasAccount ? creditsLink(site, 'aviso_sem_selo') : (oneTap ?? signUpLink(site, 'aviso_sem_selo'))}`;
}

/** Linha que vai depois de "Pronto!", dizendo quanto sobrou. */
export function usageText(usage: { freeLeft?: number; balance?: number }): string | undefined {
  if (usage.balance !== undefined) {
    return usage.balance === 1 ? 'Usou 1 crédito. Resta 1.' : `Usou 1 crédito. Restam ${usage.balance}.`;
  }
  if (usage.freeLeft !== undefined) {
    if (usage.freeLeft === 0) return 'Essa foi a última figurinha grátis de hoje.';
    return usage.freeLeft === 1 ? 'Hoje ainda tem 1 grátis.' : `Hoje ainda tem ${usage.freeLeft} grátis.`;
  }
  return undefined;
}

/**
 * Pacote que parou no meio. O link da compra só vai no primeiro aviso de limite do dia (`site`); nos outros, só o
 * texto, como em NO_FREE_SHORT_TEXT.
 */
export function packShortText(sent: number, total: number, site?: string): string {
  return site
    ? `Mandei ${sent} de ${total} figurinhas: acabaram suas figurinhas grátis de hoje e os créditos. Compre mais em ${creditsLink(site, 'pacote_incompleto')} e peça o pacote de novo.`
    : `Mandei ${sent} de ${total} figurinhas: acabaram suas figurinhas grátis de hoje e os créditos. Amanhã tem mais.`;
}
