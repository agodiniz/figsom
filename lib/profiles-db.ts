import { DEFAULT_NAME } from "@/lib/whatsapp-entry"
import { getSql } from "@/lib/db"
import { decodeCommentCursor, displayName, encodeCommentCursor } from "@/lib/comments"
import {
  HANDLE_PATTERN,
  shownName,
  type ProfileFields,
  type ProfileImageKind,
  type ProfileListItem,
  type PublicProfile,
} from "@/lib/profiles"
import { REPORT_REASONS, TRUSTED_ACCOUNT_DAYS, HIDE_AFTER_REPORTS, HIDE_AFTER_SEVERE_REPORTS, type ReportReason } from "@/lib/report-reasons"

/**
 * Consultas do perfil público e de seguir (sql/034_profiles_follows.sql e sql/035_profile_details.sql).
 * Regras em lib/profiles.ts.
 */

export class ProfileError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message)
  }
}

function db() {
  const sql = getSql()
  if (!sql) throw new ProfileError("O perfil ainda não está ligado a um banco.", 503)
  return sql
}

/** O que a própria conta vê para editar. */
export type MyProfile = ProfileFields & {
  handle: string
  avatarUrl: string | null
  bannerUrl: string | null
  /** Foto e capa fora do ar por denúncia: não dá para trocar até a revisão. */
  imagesHidden: boolean
}

/** O perfil da conta para editar, ou null sem perfil. */
export async function myProfile(userId: string): Promise<MyProfile | null> {
  const rows = (await db()`
    SELECT handle, "displayName", bio, location, website, "avatarUrl", "bannerUrl", "imagesHiddenAt" IS NOT NULL AS "imagesHidden"
    FROM profiles WHERE "userId" = ${userId}
  `) as MyProfile[]
  return rows[0] ?? null
}

/** O @apelido da conta, ou null sem perfil. */
export async function myHandle(userId: string): Promise<string | null> {
  const rows = (await db()`SELECT handle FROM profiles WHERE "userId" = ${userId}`) as { handle: string }[]
  return rows[0]?.handle ?? null
}

/**
 * Ativa o perfil ou salva @apelido e campos (já limpos por handleProblem e parseProfileFields). Devolve "taken" quando
 * o @apelido é de outra conta; `created`: o perfil não existia; `handleChanged`: trocou o @apelido.
 */
export async function saveProfile(
  userId: string,
  handle: string,
  fields: ProfileFields,
): Promise<{ created: boolean; handleChanged: boolean } | "taken"> {
  const sql = db()
  const owner = (await sql`SELECT "userId" FROM profiles WHERE handle = ${handle}`) as { userId: string }[]
  if (owner[0] && owner[0].userId !== userId) return "taken"
  const before = await myHandle(userId)
  try {
    await sql`
      INSERT INTO profiles ("userId", handle, "displayName", bio, location, website)
      VALUES (${userId}, ${handle}, ${fields.displayName}, ${fields.bio}, ${fields.location}, ${fields.website})
      ON CONFLICT ("userId") DO UPDATE SET
        handle = EXCLUDED.handle, "displayName" = EXCLUDED."displayName", bio = EXCLUDED.bio,
        location = EXCLUDED.location, website = EXCLUDED.website, "updatedAt" = now()
    `
    // Quem entrou pelo WhatsApp não tem nome de conta: o nome público passa a valer também nos comentários.
    if (fields.displayName) {
      await sql`UPDATE "user" SET name = ${fields.displayName}, "updatedAt" = NOW() WHERE id = ${userId} AND name = ${DEFAULT_NAME}`
    }
    return { created: before === null, handleChanged: before !== null && before !== handle }
  } catch (error) {
    // Duas contas pedindo o mesmo @apelido ao mesmo tempo: o índice único decide.
    if ((error as { code?: string }).code === "23505") return "taken"
    throw error
  }
}

/**
 * Troca a foto ou a capa (null tira). Devolve o endereço antigo, para apagar do R2. Sem perfil, ou com as imagens fora
 * do ar por denúncia, recusa.
 */
export async function setProfileImage(userId: string, kind: ProfileImageKind, url: string | null): Promise<string | null> {
  const sql = db()
  const rows = (await sql`
    SELECT "avatarUrl", "bannerUrl", "imagesHiddenAt" IS NOT NULL AS hidden FROM profiles WHERE "userId" = ${userId}
  `) as { avatarUrl: string | null; bannerUrl: string | null; hidden: boolean }[]
  const current = rows[0]
  if (!current) throw new ProfileError("Ative o perfil antes de pôr foto ou capa.", 409)
  if (current.hidden && url) {
    throw new ProfileError("Sua foto e sua capa estão em revisão por denúncia. Espera a revisão para trocar.", 423)
  }
  if (kind === "avatar") await sql`UPDATE profiles SET "avatarUrl" = ${url}, "updatedAt" = now() WHERE "userId" = ${userId}`
  else await sql`UPDATE profiles SET "bannerUrl" = ${url}, "updatedAt" = now() WHERE "userId" = ${userId}`
  return kind === "avatar" ? current.avatarUrl : current.bannerUrl
}

/**
 * Desativa o perfil: some do feed e da página, e quem seguia deixa de seguir. Devolve as imagens a apagar do R2, ou
 * null quando não havia perfil.
 */
export async function removeProfile(userId: string): Promise<string[] | null> {
  const sql = db()
  const [, removed] = (await sql.transaction([
    sql`DELETE FROM follows WHERE "followedId" = ${userId}`,
    sql`DELETE FROM profiles WHERE "userId" = ${userId} RETURNING "avatarUrl", "bannerUrl"`,
    sql`DELETE FROM profile_reports WHERE "userId" = ${userId}`,
  ])) as [unknown, { avatarUrl: string | null; bannerUrl: string | null }[], unknown]
  if (!removed[0]) return null
  return [removed[0].avatarUrl, removed[0].bannerUrl].filter((url): url is string => Boolean(url))
}

type ProfileRow = {
  userId: string
  handle: string
  name: string | null
  displayName: string | null
  bio: string | null
  location: string | null
  website: string | null
  avatarUrl: string | null
  bannerUrl: string | null
  joinedAt: string | Date
  followerCount: number | string
  followingCount: number | string
  stickerCount: number | string
  following: boolean
  followsYou: boolean
}

/** Perfil público pelo @apelido, com as contagens e a relação com `viewer`. Null: não existe. */
export async function getPublicProfile(
  handle: string,
  viewer: string | null,
): Promise<(PublicProfile & { userId: string }) | null> {
  if (!HANDLE_PATTERN.test(handle)) return null
  const rows = (await db()`
    SELECT p."userId", p.handle, u.name, p."displayName", p.bio, p.location, p.website, u."createdAt" AS "joinedAt",
      CASE WHEN p."imagesHiddenAt" IS NULL THEN p."avatarUrl" END AS "avatarUrl",
      CASE WHEN p."imagesHiddenAt" IS NULL THEN p."bannerUrl" END AS "bannerUrl",
      (SELECT count(*) FROM follows f WHERE f."followedId" = p."userId") AS "followerCount",
      (SELECT count(*) FROM follows f JOIN profiles fp ON fp."userId" = f."followedId"
        WHERE f."followerId" = p."userId") AS "followingCount",
      (SELECT count(*) FROM stickers s WHERE s."userId" = p."userId" AND NOT s."isPrivate" AND s."hiddenAt" IS NULL
        AND s."videoUrl" NOT LIKE '%.public.blob.vercel-storage.com/%') AS "stickerCount",
      EXISTS (SELECT 1 FROM follows f WHERE f."followerId" = ${viewer}::text AND f."followedId" = p."userId") AS following,
      EXISTS (SELECT 1 FROM follows f WHERE f."followerId" = p."userId" AND f."followedId" = ${viewer}::text) AS "followsYou"
    FROM profiles p JOIN "user" u ON u.id = p."userId"
    WHERE p.handle = ${handle}
  `) as ProfileRow[]
  const row = rows[0]
  if (!row) return null
  const joined = row.joinedAt instanceof Date ? row.joinedAt : new Date(row.joinedAt)
  return {
    userId: row.userId,
    handle: row.handle,
    name: shownName(row.displayName, row.name, displayName),
    bio: row.bio,
    location: row.location,
    website: row.website,
    avatarUrl: row.avatarUrl,
    bannerUrl: row.bannerUrl,
    joinedAt: Number.isNaN(joined.getTime()) ? new Date(0).toISOString() : joined.toISOString(),
    followerCount: Number(row.followerCount) || 0,
    followingCount: Number(row.followingCount) || 0,
    stickerCount: Number(row.stickerCount) || 0,
    following: row.following === true,
    followsYou: row.followsYou === true,
    mine: row.userId === viewer,
  }
}

/** Pessoas por página nas listas de seguidores e seguindo. */
export const FOLLOW_LIST_PAGE = 30

/**
 * Seguidores do perfil (`followers`) ou quem ele segue (`following`), só contas com perfil, dos mais novos para os
 * mais velhos. Cada linha diz se `viewer` segue e se segue `viewer`.
 */
export async function listFollows(
  ownerId: string,
  which: "followers" | "following",
  viewer: string | null,
  cursorText: string | null | undefined,
): Promise<{ people: ProfileListItem[]; nextCursor: string | null }> {
  const cursor = decodeCommentCursor(cursorText)
  const followers = which === "followers"
  const rows = (await db()`
    SELECT p.handle, u.name, p."displayName", p.bio,
      CASE WHEN p."imagesHiddenAt" IS NULL THEN p."avatarUrl" END AS "avatarUrl",
      f."createdAt"::text AS "cursorAt", p."userId",
      EXISTS (SELECT 1 FROM follows v WHERE v."followerId" = ${viewer}::text AND v."followedId" = p."userId") AS following,
      EXISTS (SELECT 1 FROM follows v WHERE v."followerId" = p."userId" AND v."followedId" = ${viewer}::text) AS "followsYou"
    FROM follows f
    JOIN profiles p ON p."userId" = CASE WHEN ${followers} THEN f."followerId" ELSE f."followedId" END
    JOIN "user" u ON u.id = p."userId"
    WHERE (CASE WHEN ${followers} THEN f."followedId" ELSE f."followerId" END) = ${ownerId}
      AND (
        ${cursor?.createdAt ?? null}::timestamptz IS NULL
        OR (f."createdAt", p."userId") < (${cursor?.createdAt ?? null}::timestamptz, ${cursor?.id ?? null}::text)
      )
    ORDER BY f."createdAt" DESC, p."userId" DESC
    LIMIT ${FOLLOW_LIST_PAGE + 1}
  `) as (Omit<ProfileRow, "joinedAt" | "followerCount" | "followingCount" | "stickerCount" | "location" | "website" | "bannerUrl"> & {
    cursorAt: string
  })[]
  const page = rows.slice(0, FOLLOW_LIST_PAGE)
  const last = page.at(-1)
  return {
    people: page.map((row) => ({
      handle: row.handle,
      name: shownName(row.displayName, row.name, displayName),
      bio: row.bio,
      avatarUrl: row.avatarUrl,
      following: row.following === true,
      followsYou: row.followsYou === true,
      mine: row.userId === viewer,
    })),
    nextCursor: rows.length > FOLLOW_LIST_PAGE && last ? encodeCommentCursor(last.cursorAt, last.userId) : null,
  }
}

export type FollowResult = { following: boolean; followerCount: number; followedId: string }

/** Segue (ou deixa de seguir) o perfil do @apelido. A própria conta não se segue. */
export async function setFollow(followerId: string, handle: string, follow: boolean): Promise<FollowResult> {
  const sql = db()
  if (!HANDLE_PATTERN.test(handle)) throw new ProfileError("Esse perfil não existe.", 404)
  const rows = (await sql`SELECT "userId" FROM profiles WHERE handle = ${handle}`) as { userId: string }[]
  const followedId = rows[0]?.userId
  if (!followedId) throw new ProfileError("Esse perfil não existe mais.", 404)
  if (followedId === followerId) throw new ProfileError("Você não pode seguir o seu próprio perfil.", 400)
  if (follow) {
    await sql`
      INSERT INTO follows ("followerId", "followedId") VALUES (${followerId}, ${followedId})
      ON CONFLICT DO NOTHING
    `
  } else {
    await sql`DELETE FROM follows WHERE "followerId" = ${followerId} AND "followedId" = ${followedId}`
  }
  const count = (await sql`SELECT count(*) AS n FROM follows WHERE "followedId" = ${followedId}`) as { n: number | string }[]
  return { following: follow, followerCount: Number(count[0]?.n) || 0, followedId }
}

/** Quantos perfis a conta segue (para a aba "Seguindo" saber se mostra o convite a seguir alguém). */
export async function followingCount(userId: string): Promise<number> {
  const rows = (await db()`
    SELECT count(*) AS n FROM follows f JOIN profiles p ON p."userId" = f."followedId" WHERE f."followerId" = ${userId}
  `) as { n: number | string }[]
  return Number(rows[0]?.n) || 0
}

const SEVERE = REPORT_REASONS.filter((reason) => reason.severe).map((reason) => reason.id as string)

/**
 * Denúncia de perfil (uma por pessoa). Como nos comentários: só denúncia de conta tira a foto e a capa do ar
 * ("imagesHiddenAt"), com as regras da figurinha; sem conta fica registrada. Null: o perfil não existe.
 */
export async function reportProfile(handle: string, reporter: string, reason: ReportReason, reporterUserId: string | null) {
  const sql = db()
  if (!HANDLE_PATTERN.test(handle)) return null
  const target = (await sql`SELECT "userId" FROM profiles WHERE handle = ${handle}`) as { userId: string }[]
  const userId = target[0]?.userId
  if (!userId) return null
  if (userId === reporterUserId) throw new ProfileError("Você não pode denunciar o seu próprio perfil.", 400)
  await sql`
    WITH account AS (
      SELECT EXISTS (
        SELECT 1 FROM "user"
        WHERE id = ${reporterUserId} AND "emailVerified" AND "createdAt" < NOW() - make_interval(days => ${TRUSTED_ACCOUNT_DAYS})
      ) AS trusted
    )
    INSERT INTO profile_reports ("userId", reporter, reason, trusted)
    SELECT ${userId}, ${reporter}, ${reason}, account.trusted FROM account
    ON CONFLICT DO NOTHING
  `
  const hidden = await sql`
    UPDATE profiles SET "imagesHiddenAt" = NOW()
    WHERE "userId" = ${userId} AND "imagesHiddenAt" IS NULL
      AND ("avatarUrl" IS NOT NULL OR "bannerUrl" IS NOT NULL) AND (
        EXISTS (SELECT 1 FROM profile_reports WHERE "userId" = ${userId} AND reason = ANY(${SEVERE}) AND trusted)
        OR (SELECT count(*) FROM profile_reports
          WHERE "userId" = ${userId} AND reason = ANY(${SEVERE}) AND reporter LIKE 'user:%') >= ${HIDE_AFTER_SEVERE_REPORTS}
        OR (SELECT count(*) FROM profile_reports WHERE "userId" = ${userId} AND reporter LIKE 'user:%') >= ${HIDE_AFTER_REPORTS}
      )
    RETURNING "userId"
  `
  return { hidden: hidden.length > 0, userId }
}
