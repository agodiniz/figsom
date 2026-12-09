import { authorKey, posthogVisitor, trackFeedServer, type FeedServerEvent } from "@/lib/analytics-server"
import type { getSql } from "@/lib/db"
import { parseFeedContext, type AuthorKind } from "@/lib/feed-analytics"
import { safeErrorMessage } from "@/lib/sanitize"

type Sql = NonNullable<ReturnType<typeof getSql>>

export type FeedStickerFacts = {
  category: string | null
  ownerId: string | null
  duration: number
  /** `casa`, `perfil` ou `anonimo` (lib/feed-analytics.ts authorKind). Ausente: não lido. */
  authorKind?: AuthorKind
}

/** Categoria, dono, duração e tipo de autor da figurinha, para as propriedades comuns do servidor. Null se não existe. */
export async function feedStickerFacts(sql: Sql, stickerId: string): Promise<FeedStickerFacts | null> {
  try {
    const rows = (await sql`
      SELECT s.category, s."userId", s.duration,
        CASE
          WHEN s."userId" IS NULL AND s."sourceUrl" IS NOT NULL THEN 'casa'
          WHEN EXISTS (SELECT 1 FROM profiles p WHERE p."userId" = s."userId") THEN 'perfil'
          ELSE 'anonimo'
        END AS "authorKind"
      FROM stickers s WHERE s.id = ${stickerId} LIMIT 1
    `) as { category: string | null; userId: string | null; duration: number | string; authorKind: AuthorKind }[]
    if (!rows[0]) return null
    return {
      category: rows[0].category ?? null,
      ownerId: rows[0].userId ?? null,
      duration: Number(rows[0].duration) || 0,
      authorKind: rows[0].authorKind,
    }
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
    const ownerId = sticker?.ownerId ?? null
    // Segue quem fez? Só pergunta ao banco quando dá para seguir (conta com perfil, e não é a própria).
    const follows =
      !system && userId && ownerId && ownerId !== userId && sticker?.authorKind === "perfil"
        ? (
            (await sql`
              SELECT 1 FROM follows WHERE "followerId" = ${userId} AND "followedId" = ${ownerId} LIMIT 1
            `) as unknown[]
          ).length > 0
        : false
    await trackFeedServer(
      event,
      system ? { system: true } : { userId, anonId: ph ?? posthogVisitor(request) },
      {
        figurinha_id: stickerId,
        autor_id: authorKey(sticker?.ownerId),
        categoria: sticker?.category ?? null,
        eh_autor: Boolean(!system && userId && sticker?.ownerId === userId),
        ...(sticker?.authorKind ? { autor_tipo: sticker.authorKind } : {}),
        segue_autor: follows,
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
