/** Regras do cartão de Natal, sem dependências de servidor: valem no navegador e na API. */

export type CardTier = "lembranca" | "presente"
export type Envelope = "vermelho" | "verde" | "dourado"

export const ENVELOPES: readonly { id: Envelope; label: string; hint: string; paper: string; flap: string; seal: string }[] = [
  { id: "vermelho", label: "Vermelho", hint: "Clássico de Natal", paper: "#C62F27", flap: "#A92620", seal: "#F2B84B" },
  { id: "verde", label: "Verde", hint: "Pinheiro e floresta", paper: "#1D6B47", flap: "#155437", seal: "#F2B84B" },
  { id: "dourado", label: "Dourado", hint: "Presente embrulhado", paper: "#F2B84B", flap: "#DE9D2E", seal: "#D9322A" },
]

export const MIN_STICKERS = 3
/** Teto de figurinhas que o bot manda de uma vez. */
export const MAX_STICKERS = 30

export const TIERS: Record<CardTier, { name: string; max: number; envelopes: readonly Envelope[]; perks: string[] }> = {
  lembranca: {
    name: "Lembrança",
    max: 6,
    envelopes: ["vermelho"],
    perks: ["Até 6 figurinhas", "Envelope vermelho", "Dedicatória", "30 dias de Plano Ilimitado"],
  },
  presente: {
    name: "Presente",
    max: MAX_STICKERS,
    envelopes: ["vermelho", "verde", "dourado"],
    perks: ["Até 30 figurinhas", "3 cores de envelope", "Dedicatória", "30 dias de Plano Ilimitado"],
  },
}

export const DEFAULT_PRICES: Record<CardTier, number> = { lembranca: 2490, presente: 2990 }

export const NAME_MAX = 40
export const MESSAGE_MAX = 300

export const SUGGESTIONS = [
  "Feliz Natal! Cada som aqui é uma lembrança nossa.",
  "Abre com o som ligado e ri comigo. Te amo!",
  "Guardei esses sons pra você. Bom Natal!",
]

export function findTier(value: unknown): CardTier | null {
  return value === "lembranca" || value === "presente" ? value : null
}

export function findEnvelope(value: unknown): Envelope {
  return ENVELOPES.find((envelope) => envelope.id === value)?.id ?? "vermelho"
}

/** Mesmas letras do código do WhatsApp: sem 0/O e 1/I/L. 10 delas dão 49 bits, o que não se adivinha. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
export const CARD_CODE = /^[A-HJKMNP-Z2-9]{10}$/

export function newCardCode() {
  // Descarta os bytes que enviesariam o resto da divisão.
  const limit = 256 - (256 % ALPHABET.length)
  let code = ""
  while (code.length < 10) {
    for (const byte of crypto.getRandomValues(new Uint8Array(16))) {
      if (byte < limit && code.length < 10) code += ALPHABET[byte % ALPHABET.length]
    }
  }
  return code
}

export function cleanText(value: unknown, max: number) {
  if (typeof value !== "string") return ""
  return Array.from(value.replace(/[\u0000-\u0009\u000B-\u001F\u007F<>]/g, "")).slice(0, max).join("")
}

export type CardContent = { recipient: string; sender: string; message: string; envelope: Envelope; count: number }

/** O que falta para gerar o link, ou null quando está completo. */
export function publishProblem(card: CardContent, tier: CardTier): string | null {
  const rules = TIERS[tier]
  if (card.count < MIN_STICKERS) return `Escolha pelo menos ${MIN_STICKERS} figurinhas.`
  if (card.count > rules.max) return `O ${rules.name} leva até ${rules.max} figurinhas. Tire ${card.count - rules.max}.`
  if (!card.recipient.trim() || !card.sender.trim()) return "Preencha para quem é e de quem é."
  if (!card.message.trim()) return "Escreva a dedicatória."
  if (!rules.envelopes.includes(card.envelope)) return `O ${rules.name} usa o envelope vermelho.`
  return null
}

export function cardPixDescription(tier: CardTier) {
  return `Figurinhas - Cartao ${tier === "presente" ? "Presente" : "Lembranca"}`
}

export function cardPath(code: string) {
  return `/c/${code}`
}

export function cardShareText(url: string) {
  return `Fiz um cartão de Natal pra você 🎄 Abre com o som ligado: ${url}`
}

/** Mensagem que leva o presente ao bot. O bot lê só o "PACOTE-<código>" (bot/src/request.ts). */
export function cardRequestText(code: string) {
  return `Quero meu presente de Natal 🎁 PACOTE-${code}`
}
