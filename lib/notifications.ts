import { after } from "next/server"
import webpush from "web-push"
import { decodeCommentCursor, displayName, encodeCommentCursor } from "@/lib/comments"
import { getSql } from "@/lib/db"
import { shownName } from "@/lib/profiles"
import { safeErrorMessage } from "@/lib/sanitize"

/**
 * Notificações da conta (sql/037_notifications.sql): figurinha recebida de amigo, novo seguidor, reação e comentário
 * numa figurinha dela, resposta a um comentário dela. Ficam em /notificacoes e, com o push ligado (Web Push, chaves
 * VAPID nas variáveis de ambiente), chegam no celular. Quem fez a ação nunca é avisado da própria ação.
 */

export type NotificationKind = "envio" | "seguidor" | "reacao" | "comentario" | "resposta"

export type AppNotification = {
  id: string
  kind: NotificationKind
  createdAt: string
  seen: boolean
  actor: { name: string; handle: string | null; avatarUrl: string | null }
  sticker: { id: string; title: string; thumbnailUrl: string } | null
}

/** Notificações por página em /notificacoes. */
export const NOTIFICATIONS_PAGE = 30

/** Os tipos que não empilham (índice notifications_once_idx): repetir só sobe a notificação. */
const ONCE: NotificationKind[] = ["envio", "seguidor", "reacao"]

type NotifyInput = {
  /** Quem recebe. Null (figurinha sem dono, do coletor) ou a própria conta: não avisa. */
  userId: string | null | undefined
  kind: NotificationKind
  actorId: string
  stickerId?: string | null
  commentId?: string | null
}

/**
 * Grava a notificação e, depois da resposta (after), manda o push. Reagir de novo (ou trocar a reação) não manda outro
 * push; enviar a mesma figurinha de novo, sim. Erros só vão para o log: notificar nunca derruba a ação.
 */
export async function notify(input: NotifyInput) {
  const { userId, kind, actorId } = input
  if (!userId || userId === actorId) return
  const sql = getSql()
  if (!sql) return
  try {
    const stickerId = input.stickerId ?? null
    const commentId = input.commentId ?? null
    const rows = ONCE.includes(kind)
      ? ((await sql`
          INSERT INTO notifications ("userId", kind, "actorId", "stickerId", "commentId")
          VALUES (${userId}, ${kind}, ${actorId}, ${stickerId}, ${commentId})
          ON CONFLICT ("userId", kind, "actorId", (COALESCE("stickerId", ''))) WHERE kind IN ('envio', 'seguidor', 'reacao')
          DO UPDATE SET "createdAt" = NOW(), "seenAt" = NULL
          RETURNING (xmax = 0) AS fresh
        `) as { fresh: boolean }[])
      : ((await sql`
          INSERT INTO notifications ("userId", kind, "actorId", "stickerId", "commentId")
          VALUES (${userId}, ${kind}, ${actorId}, ${stickerId}, ${commentId})
          RETURNING TRUE AS fresh
        `) as { fresh: boolean }[])
    const fresh = rows[0]?.fresh === true
    if (!fresh && kind !== "envio") return
    after(() => sendPush(userId, kind, actorId, stickerId))
  } catch (error) {
    console.error("notify failed", safeErrorMessage(error))
  }
}

/**
 * Reação, comentário ou resposta numa figurinha: avisa quem fez a figurinha (e, na resposta, quem escreveu o
 * comentário respondido, como "resposta"; sendo a mesma pessoa, só a resposta).
 */
export async function notifyStickerActivity(
  kind: "reacao" | "comentario",
  { actorId, stickerId, commentId, parentId }: { actorId: string; stickerId: string; commentId?: string; parentId?: string | null },
) {
  const sql = getSql()
  if (!sql) return
  try {
    const [row] = (await sql`
      SELECT s."userId" AS owner,
        (SELECT c."userId" FROM sticker_comments c WHERE c.id = ${parentId ?? null}::text) AS "parentAuthor"
      FROM stickers s WHERE s.id = ${stickerId}
    `) as { owner: string | null; parentAuthor: string | null }[]
    if (!row) return
    if (row.parentAuthor) await notify({ userId: row.parentAuthor, kind: "resposta", actorId, stickerId, commentId })
    if (row.owner && row.owner !== row.parentAuthor) await notify({ userId: row.owner, kind, actorId, stickerId, commentId })
  } catch (error) {
    console.error("notify sticker failed", safeErrorMessage(error))
  }
}

/** O texto de cada tipo, com o nome de quem fez e o título da figurinha. Igual na página e no push. */
export function notificationText(kind: NotificationKind, actor: string, title: string | null) {
  const sticker = title ? `“${title}”` : "sua figurinha"
  switch (kind) {
    case "envio":
      return `${actor} te enviou ${title ? `“${title}”` : "uma figurinha"}`
    case "seguidor":
      return `${actor} começou a te seguir`
    case "reacao":
      return `${actor} reagiu a ${sticker}`
    case "comentario":
      return `${actor} comentou em ${sticker}`
    case "resposta":
      return `${actor} respondeu seu comentário em ${title ? `“${title}”` : "uma figurinha"}`
  }
}

/** Onde tocar leva: a figurinha (em tela cheia), o perfil de quem seguiu, ou a lista de notificações. */
export function notificationHref(kind: NotificationKind, actorHandle: string | null, stickerId: string | null) {
  if (kind === "seguidor") return actorHandle ? `/perfil/${actorHandle}` : "/notificacoes"
  return stickerId ? `/feed/${stickerId}` : "/notificacoes"
}

let vapidReady: boolean | null = null

/** Liga as chaves VAPID uma vez. Sem elas (dev sem .env), o push fica desligado e só a página mostra. */
function pushConfigured() {
  if (vapidReady !== null) return vapidReady
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim()
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim()
  const subject = process.env.VAPID_SUBJECT?.trim() || "https://figurinhascomaudio.app"
  vapidReady = Boolean(publicKey && privateKey)
  if (vapidReady) webpush.setVapidDetails(subject, publicKey!, privateKey!)
  return vapidReady
}

async function sendPush(userId: string, kind: NotificationKind, actorId: string, stickerId: string | null) {
  const sql = getSql()
  if (!sql || !pushConfigured()) return
  try {
    const subscriptions = (await sql`
      SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE "userId" = ${userId}
    `) as { endpoint: string; p256dh: string; auth: string }[]
    if (subscriptions.length === 0) return
    const [info] = (await sql`
      SELECT u.name, p."displayName", p.handle,
        (SELECT title FROM stickers WHERE id = ${stickerId}::text) AS title
      FROM "user" u LEFT JOIN profiles p ON p."userId" = u.id
      WHERE u.id = ${actorId}
    `) as { name: string | null; displayName: string | null; handle: string | null; title: string | null }[]
    const actor = shownName(info?.displayName ?? null, info?.name ?? null, displayName)
    const payload = JSON.stringify({
      title: "Figurinhas com áudio",
      body: notificationText(kind, actor, info?.title ?? null),
      url: notificationHref(kind, info?.handle ?? null, stickerId),
      // A mesma ação da mesma pessoa substitui o aviso anterior no celular, em vez de empilhar.
      tag: `${kind}:${actorId}:${stickerId ?? ""}`,
    })
    const gone: string[] = []
    await Promise.all(
      subscriptions.map(async (subscription) => {
        try {
          await webpush.sendNotification(
            { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
            payload,
            { TTL: 60 * 60 * 24, urgency: "normal" },
          )
        } catch (error) {
          const status = (error as { statusCode?: number }).statusCode
          // Expirou ou a pessoa tirou a permissão: o endereço não serve mais.
          if (status === 404 || status === 410) gone.push(subscription.endpoint)
          else console.error("push failed", status ?? safeErrorMessage(error))
        }
      }),
    )
    if (gone.length) await sql`DELETE FROM push_subscriptions WHERE endpoint = ANY(${gone}::text[])`
  } catch (error) {
    console.error("push failed", safeErrorMessage(error))
  }
}

/** A lista de /notificacoes, das mais novas, sem as de figurinhas que saíram do ar. */
export async function listNotifications(
  userId: string,
  cursorText: string | null | undefined,
): Promise<{ notifications: AppNotification[]; nextCursor: string | null }> {
  const sql = getSql()
  if (!sql) return { notifications: [], nextCursor: null }
  const cursor = decodeCommentCursor(cursorText)
  const rows = (await sql`
    SELECT n.id::text AS id, n.kind, n."createdAt"::text AS "createdAt", n."seenAt" IS NOT NULL AS seen,
      u.name, p."displayName", p.handle,
      CASE WHEN p."imagesHiddenAt" IS NULL THEN p."avatarUrl" END AS "avatarUrl",
      s.id AS "stickerId", s.title, s."thumbnailUrl"
    FROM notifications n
    JOIN "user" u ON u.id = n."actorId"
    LEFT JOIN profiles p ON p."userId" = n."actorId"
    LEFT JOIN stickers s ON s.id = n."stickerId"
    WHERE n."userId" = ${userId}
      AND (n."stickerId" IS NULL OR (NOT s."isPrivate" AND s."hiddenAt" IS NULL))
      AND (
        ${cursor?.createdAt ?? null}::timestamptz IS NULL
        OR (n."createdAt", n.id) < (${cursor?.createdAt ?? null}::timestamptz, ${cursor?.id ?? null}::bigint)
      )
    ORDER BY n."createdAt" DESC, n.id DESC
    LIMIT ${NOTIFICATIONS_PAGE + 1}
  `) as {
    id: string
    kind: NotificationKind
    createdAt: string
    seen: boolean
    name: string | null
    displayName: string | null
    handle: string | null
    avatarUrl: string | null
    stickerId: string | null
    title: string | null
    thumbnailUrl: string | null
  }[]
  const page = rows.slice(0, NOTIFICATIONS_PAGE)
  const last = page.at(-1)
  return {
    notifications: page.map((row) => ({
      id: row.id,
      kind: row.kind,
      createdAt: row.createdAt,
      seen: row.seen,
      actor: { name: shownName(row.displayName, row.name, displayName), handle: row.handle, avatarUrl: row.avatarUrl },
      sticker:
        row.stickerId && row.thumbnailUrl
          ? { id: row.stickerId, title: row.title || "Figurinha", thumbnailUrl: row.thumbnailUrl }
          : null,
    })),
    nextCursor: rows.length > NOTIFICATIONS_PAGE && last ? encodeCommentCursor(last.createdAt, last.id) : null,
  }
}

/** Quantas notificações e quantas figurinhas recebidas a conta ainda não viu (o número no avatar e no menu). */
export async function unseenCounts(userId: string): Promise<{ notifications: number; shares: number }> {
  const sql = getSql()
  if (!sql) return { notifications: 0, shares: 0 }
  const [row] = (await sql`
    SELECT
      (SELECT COUNT(*)::int FROM notifications WHERE "userId" = ${userId} AND "seenAt" IS NULL) AS notifications,
      (SELECT COUNT(*)::int FROM sticker_shares sh
        JOIN stickers s ON s.id = sh."stickerId" AND NOT s."isPrivate" AND s."hiddenAt" IS NULL
        WHERE sh."recipientId" = ${userId} AND sh."seenAt" IS NULL) AS shares
  `) as { notifications: number; shares: number }[]
  return { notifications: row?.notifications ?? 0, shares: row?.shares ?? 0 }
}

/** Abriu /notificacoes: tudo passa a visto. */
export async function markNotificationsSeen(userId: string) {
  const sql = getSql()
  if (!sql) return
  await sql`UPDATE notifications SET "seenAt" = NOW() WHERE "userId" = ${userId} AND "seenAt" IS NULL`
}

/** Liga o push deste aparelho para a conta (o mesmo endpoint troca de conta se outra entrar nele). */
export async function savePushSubscription(userId: string, subscription: { endpoint: string; p256dh: string; auth: string }) {
  const sql = getSql()
  if (!sql) throw new Error("sem banco")
  await sql`
    INSERT INTO push_subscriptions (endpoint, "userId", p256dh, auth)
    VALUES (${subscription.endpoint}, ${userId}, ${subscription.p256dh}, ${subscription.auth})
    ON CONFLICT (endpoint) DO UPDATE SET "userId" = excluded."userId", p256dh = excluded.p256dh, auth = excluded.auth
  `
}

export async function deletePushSubscription(userId: string, endpoint: string) {
  const sql = getSql()
  if (!sql) return
  await sql`DELETE FROM push_subscriptions WHERE endpoint = ${endpoint} AND "userId" = ${userId}`
}
