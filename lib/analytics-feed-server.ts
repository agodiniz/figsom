import { authorKey, posthogVisitor, trackFeedServer, type FeedServerEvent } from "@/lib/analytics-server"
import type { getSql } from "@/lib/db"
import { parseFeedContext } from "@/lib/feed-analytics"
import { safeErrorMessage } from "@/lib/sanitize"

type Sql = NonNullable<ReturnType<typeof getSql>>

export type FeedStickerFacts = { category: string | null; ownerId: string | null; duration: number }

/** Categoria, dono e duração da figurinha, para as propriedades comuns dos eventos do servidor. Null se não existe. */
export async function feedStickerFacts(sql: Sql, stickerId: string): Promise<FeedStickerFacts | null> {
  try {
    const rows = (await sql`
      SELECT category, "userId", duration FROM stickers WHERE id = ${stickerId} LIMIT 1
    `) as { category: string | null; userId: string | null; duration: number | string }[]
    if (!rows[0]) return null
    return { category: rows[0].category ?? null, ownerId: rows[0].userId ?? null, duration: Number(rows[0].duration) || 0 }
  } catch (error) {
    console.error("feed facts failed", safeErrorMessage(error))
    return null
  }
}

/**
 * Manda um evento do feed depois de gravar, com as mesmas propriedades comuns do navegador. O contexto (superfície,
 * posição, via e o id anônimo do PostHog) vem do corpo do pedido (`contexto`), conferido em parseFeedContext.
 * Nunca lança e espera o envio: quem chama dá await antes de responder (a Vercel congela a função depois).
 */
export async function trackFeedFromRequest(
  sql: Sql,
  event: FeedServerEvent,
  {
    request,
    stickerId,
    userId,
    context,
    properties = {},
    facts,
    system = false,
  }: {
    request: Request
    stickerId: string
    userId: string | null
    context: unknown
    properties?: Record<string, string | number | boolean | null>
    /** Já lidos por quem chama (evita outra consulta). */
    facts?: FeedStickerFacts | null
    /** Ação do site, não da pessoa do pedido (a remoção automática depois da denúncia). */
    system?: boolean
  },
) {
  try {
    const sticker = facts === undefined ? await feedStickerFacts(sql, stickerId) : facts
    const { superficie, posicao, via, ph } = parseFeedContext(context)
    await trackFeedServer(
      event,
      system ? { system: true } : { userId, anonId: ph ?? posthogVisitor(request) },
      {
        figurinha_id: stickerId,
        autor_id: authorKey(sticker?.ownerId),
        categoria: sticker?.category ?? null,
        eh_autor: Boolean(!system && userId && sticker?.ownerId === userId),
        superficie,
        posicao,
        ...(via ? { via } : {}),
        ...properties,
      },
    )
  } catch (error) {
    // Analytics nunca pode quebrar uma reação, um comentário ou uma denúncia.
    console.error("feed event failed", safeErrorMessage(error))
  }
}

/** Horas desde a primeira denúncia, com uma casa (para horas_ate_remocao). Null sem denúncia. */
export function hoursSince(first: string | Date | null | undefined, now = Date.now()): number | null {
  if (!first) return null
  const time = (first instanceof Date ? first : new Date(first)).getTime()
  if (Number.isNaN(time)) return null
  return Math.round(((now - time) / 3_600_000) * 10) / 10
}
