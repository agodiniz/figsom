/**
 * Cartão de Natal no banco (sql/042_cartao_natal.sql). A compra do cartão é o que libera criar figurinha
 * personalizada nele: plano e créditos da conta não entram. Só servidor.
 */
import { identifyServer, trackServer } from "@/lib/analytics-server"
import {
  cleanText,
  DEFAULT_PRICES,
  findEnvelope,
  findTier,
  MAX_STICKERS,
  MESSAGE_MAX,
  NAME_MAX,
  newCardCode,
  publishProblem,
  type CardTier,
  type Envelope,
} from "@/lib/card-rules"
import { likePattern, SQL_ACCENTS_FROM, SQL_ACCENTS_TO } from "@/lib/categories"
import { CreditError } from "@/lib/credits"
import { getSql } from "@/lib/db"
import { hashStickerClaim } from "@/lib/login-request"
import { isUuid } from "@/lib/pack-rules"

function db() {
  const sql = getSql()
  if (!sql) throw new CreditError("O banco ainda não está configurado.", 503)
  return sql
}

export async function cardConfig() {
  const rows = (await db()`
    SELECT key, value FROM app_config WHERE key IN ('cartao_precos', 'cartao_dias_bonus', 'links_por_cartao')
  `) as { key: string; value: unknown }[]
  const values = new Map(rows.map((row) => [row.key, row.value]))
  const prices = (values.get("cartao_precos") ?? {}) as Partial<Record<CardTier, number>>
  const price = (tier: CardTier) => {
    const value = prices[tier]
    return Number.isInteger(value) && value! >= 100 ? value! : DEFAULT_PRICES[tier]
  }
  const int = (key: string, fallback: number) => {
    const value = values.get(key)
    return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : fallback
  }
  return {
    prices: { lembranca: price("lembranca"), presente: price("presente") },
    bonusDays: int("cartao_dias_bonus", 30),
    linksPerCard: int("links_por_cartao", 50),
  }
}

export type CardSticker = { id: string; title: string | null; thumbnailUrl: string; videoUrl: string }

export type Card = {
  id: string
  code: string
  recipient: string
  sender: string
  message: string
  envelope: Envelope
  tier: CardTier | null
  paid: boolean
  published: boolean
  stickers: CardSticker[]
}

type Row = {
  id: string
  code: string
  userId: string
  recipient: string
  sender: string
  message: string
  envelope: string
  tier: string | null
  paid: boolean
  published: boolean
}

async function withStickers(row: Row): Promise<Card> {
  // Privada de outra pessoa não entra, mesmo que o id tenha sido guardado.
  const stickers = (await db()`
    SELECT s.id, s.title, s."thumbnailUrl", s."videoUrl"
    FROM card_stickers cs JOIN stickers s ON s.id = cs."stickerId"
    WHERE cs."cardId" = ${row.id} AND s."hiddenAt" IS NULL AND (NOT s."isPrivate" OR s."userId" = ${row.userId})
    ORDER BY cs.position
  `) as CardSticker[]
  return {
    id: row.id,
    code: row.code,
    recipient: row.recipient,
    sender: row.sender,
    message: row.message,
    envelope: findEnvelope(row.envelope),
    tier: findTier(row.tier),
    paid: row.paid,
    published: row.published,
    stickers,
  }
}

/** O cartão do dono, ou null. */
export async function ownCard(userId: string, cardId: unknown): Promise<Card | null> {
  if (!isUuid(cardId)) return null
  const rows = (await db()`
    SELECT id, code, "userId", recipient, sender, message, envelope, tier,
           "paidAt" IS NOT NULL AS paid, "publishedAt" IS NOT NULL AS published
    FROM cards WHERE id = ${cardId} AND "userId" = ${userId}
  `) as Row[]
  return rows[0] ? withStickers(rows[0]) : null
}

/** O cartão que a pessoa ainda está montando: o pago vem antes. */
export async function draftCard(userId: string): Promise<Card | null> {
  const rows = (await db()`
    SELECT id, code, "userId", recipient, sender, message, envelope, tier,
           "paidAt" IS NOT NULL AS paid, "publishedAt" IS NOT NULL AS published
    FROM cards WHERE "userId" = ${userId} AND "publishedAt" IS NULL
    ORDER BY ("paidAt" IS NOT NULL) DESC, "updatedAt" DESC LIMIT 1
  `) as Row[]
  return rows[0] ? withStickers(rows[0]) : null
}

/** Cartão pago e com link gerado, para quem recebe. */
export async function publicCard(code: string): Promise<Card | null> {
  const rows = (await db()`
    SELECT id, code, "userId", recipient, sender, message, envelope, tier, TRUE AS paid, TRUE AS published
    FROM cards WHERE code = ${code} AND "paidAt" IS NOT NULL AND "publishedAt" IS NOT NULL
  `) as Row[]
  return rows[0] ? withStickers(rows[0]) : null
}

export type CardInput = Record<string, unknown>

/** Cria ou atualiza o rascunho. Devolve null se o cartão não é da pessoa ou já tem link. */
export async function saveCard(userId: string, input: CardInput): Promise<Card | null> {
  const sql = db()
  const recipient = cleanText(input.recipient, NAME_MAX)
  const sender = cleanText(input.sender, NAME_MAX)
  const message = cleanText(input.message, MESSAGE_MAX)
  const envelope = findEnvelope(input.envelope)
  let id: string
  if (isUuid(input.id)) {
    const rows = await sql`
      UPDATE cards SET recipient = ${recipient}, sender = ${sender}, message = ${message}, envelope = ${envelope},
                       "updatedAt" = NOW()
      WHERE id = ${input.id} AND "userId" = ${userId} AND "publishedAt" IS NULL
      RETURNING id
    `
    if (!rows[0]) return null
    id = String(rows[0].id)
  } else {
    id = crypto.randomUUID()
    await sql`
      INSERT INTO cards (id, code, "userId", recipient, sender, message, envelope)
      VALUES (${id}, ${newCardCode()}, ${userId}, ${recipient}, ${sender}, ${message}, ${envelope})
    `
  }
  if (Array.isArray(input.stickers)) {
    await claimStickers(userId, input.claims)
    const ids = [...new Set(input.stickers.filter(isUuid))].slice(0, MAX_STICKERS)
    await sql`DELETE FROM card_stickers WHERE "cardId" = ${id}`
    // Só entra figurinha pública ou da própria pessoa.
    await sql`
      INSERT INTO card_stickers ("cardId", "stickerId", position)
      SELECT ${id}, s.id, wanted.position
      FROM unnest(${ids}::text[]) WITH ORDINALITY AS wanted(id, position)
      JOIN stickers s ON s.id = wanted.id
      WHERE s."hiddenAt" IS NULL AND (NOT s."isPrivate" OR s."userId" = ${userId})
    `
  }
  return ownCard(userId, id)
}

/** O cartão que ainda aceita figurinha nova: o da pessoa e sem link. */
export async function openCard(userId: string, cardId: unknown) {
  const card = await ownCard(userId, cardId)
  return card && !card.published ? card : null
}

/** Figurinha criada antes da conta: quem guardou o segredo dela vira dono. */
async function claimStickers(userId: string, claims: unknown) {
  if (!Array.isArray(claims)) return
  for (const item of claims.slice(0, MAX_STICKERS)) {
    const { id, claim } = (item ?? {}) as { id?: unknown; claim?: unknown }
    if (!isUuid(id) || typeof claim !== "string") continue
    await db()`
      UPDATE stickers SET "userId" = ${userId}, "claimHash" = NULL
      WHERE id = ${id} AND "userId" IS NULL AND "claimHash" = ${hashStickerClaim(claim)}
    `
  }
}

/** Reserva uma busca de link do cartão pago. release() devolve quando a busca falha. */
export async function takeCardLink(userId: string, cardId: string) {
  const sql = db()
  const { linksPerCard } = await cardConfig()
  const rows = await sql`
    UPDATE cards SET "linksUsed" = "linksUsed" + 1
    WHERE id = ${cardId} AND "userId" = ${userId} AND "paidAt" IS NOT NULL AND "publishedAt" IS NULL
      AND "linksUsed" < ${linksPerCard}
    RETURNING id
  `
  if (!rows[0]) return null
  return async () => {
    await sql`UPDATE cards SET "linksUsed" = GREATEST("linksUsed" - 1, 0) WHERE id = ${cardId}`.catch(() => undefined)
  }
}

export async function addCardSticker(cardId: string, stickerId: string) {
  await db()`
    INSERT INTO card_stickers ("cardId", "stickerId", position)
    SELECT ${cardId}, ${stickerId}, COALESCE(MAX(position), 0) + 1 FROM card_stickers WHERE "cardId" = ${cardId}
    HAVING COUNT(*) < ${MAX_STICKERS}
    ON CONFLICT DO NOTHING
  `
}

/** Gera o link: confere o pagamento e o que o cartão escolhido permite. */
export async function publishCard(userId: string, cardId: unknown): Promise<{ card: Card } | { error: string }> {
  const card = await ownCard(userId, cardId)
  if (!card) return { error: "Cartão não encontrado." }
  if (!card.paid || !card.tier) return { error: "Falta pagar o cartão." }
  const problem = publishProblem({ ...card, count: card.stickers.length }, card.tier)
  if (problem) return { error: problem }
  await db()`UPDATE cards SET "publishedAt" = COALESCE("publishedAt", NOW()) WHERE id = ${card.id}`
  return { card: { ...card, published: true } }
}

export type PickSource = "acervo" | "minhas"
export type PickFilters = { search: string | null; category: string | null; offset: number }
export const PICK_PAGE_SIZE = 24

/**
 * Figurinhas prontas para escolher, em páginas: o acervo (as de Natal primeiro, depois as públicas) e as da pessoa.
 * `search` já normalizado (normalizeSearch) e `category` um slug conhecido; só o acervo filtra por categoria.
 */
export async function pickableStickers(
  source: PickSource,
  userId: string | null,
  { search, category, offset }: PickFilters,
): Promise<{ stickers: CardSticker[]; more: boolean }> {
  if (source === "minhas" && !userId) return { stickers: [], more: false }
  const sql = db()
  const pattern = search ? likePattern(search) : null
  const titleMatches = sql`(${pattern}::text IS NULL OR translate(lower(coalesce(title, '')), ${SQL_ACCENTS_FROM}, ${SQL_ACCENTS_TO}) LIKE ${pattern})`
  const rows = (
    source === "minhas"
      ? await sql`
          SELECT id, title, "thumbnailUrl", "videoUrl" FROM stickers
          WHERE "userId" = ${userId} AND "hiddenAt" IS NULL AND ${titleMatches}
          ORDER BY "createdAt" DESC, id LIMIT ${PICK_PAGE_SIZE + 1} OFFSET ${offset}`
      : await sql`
          SELECT id, title, "thumbnailUrl", "videoUrl" FROM stickers
          WHERE NOT "isPrivate" AND "hiddenAt" IS NULL AND ${titleMatches}
            AND (${category}::text IS NULL OR category = ${category})
          ORDER BY (coalesce(category, '') = 'natal-acervo') DESC, "createdAt" DESC, id LIMIT ${PICK_PAGE_SIZE + 1} OFFSET ${offset}`
  ) as CardSticker[]
  return { stickers: rows.slice(0, PICK_PAGE_SIZE), more: rows.length > PICK_PAGE_SIZE }
}

export type CardOrder = {
  id: string
  cardId: string
  userId: string
  tier: CardTier
  amountCents: number
  status: "PENDING" | "PAID" | "EXPIRED" | "REFUNDED" | "FAILED"
  pixId: string | null
}

export async function createCardOrder(input: {
  cardId: string
  userId: string
  tier: CardTier
  amountCents: number
  bonusDays: number
  devMode: boolean
}) {
  const id = crypto.randomUUID()
  await db()`
    INSERT INTO card_orders (id, "cardId", "userId", tier, "amountCents", "bonusDays", "devMode")
    VALUES (${id}, ${input.cardId}, ${input.userId}, ${input.tier}, ${input.amountCents}, ${input.bonusDays}, ${input.devMode})
  `
  return id
}

export async function attachCardPix(orderId: string, pixId: string) {
  await db()`UPDATE card_orders SET "pixId" = ${pixId} WHERE id = ${orderId}`
}

export async function failCardOrder(orderId: string) {
  await db()`UPDATE card_orders SET status = 'FAILED' WHERE id = ${orderId} AND status = 'PENDING'`
}

export async function expireCardOrder(orderId: string) {
  await db()`UPDATE card_orders SET status = 'EXPIRED' WHERE id = ${orderId} AND status = 'PENDING'`
}

export async function getCardOrder(userId: string, orderId: string): Promise<CardOrder | null> {
  const rows = await db()`
    SELECT id, "cardId", "userId", tier, "amountCents", status, "pixId"
    FROM card_orders WHERE id = ${orderId} AND "userId" = ${userId}
  `
  return (rows[0] as CardOrder | undefined) ?? null
}

/** Pix do cartão confirmado. Devolve true só na primeira vez que ativa. */
export async function markCardPaid(pixId: string, amountCents: number) {
  const rows = await db()`SELECT * FROM figsom_card_paid(${pixId}, ${amountCents})`
  const order = rows[0] as CardOrder | undefined
  if (!order) return false
  await identifyServer(order.userId)
  await trackServer("cartao_pago", order.userId, {
    plano: order.tier,
    valor: Number(order.amountCents) / 100,
    cartao_id: order.cardId,
  })
  return true
}

export async function markCardRefunded(pixId: string) {
  const rows = await db()`SELECT figsom_card_refund(${pixId}) AS done`
  return Boolean(rows[0]?.done)
}
