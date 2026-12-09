import { getSql } from "@/lib/db"
import { displayName } from "@/lib/comments"
import { HANDLE_PATTERN, type PublicProfile } from "@/lib/profiles"

/** Consultas do perfil público e de seguir (sql/034_profiles_follows.sql). Regras em lib/profiles.ts. */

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

/** O @apelido da conta, ou null sem perfil. */
export async function myHandle(userId: string): Promise<string | null> {
  const rows = (await db()`SELECT handle FROM profiles WHERE "userId" = ${userId}`) as { handle: string }[]
  return rows[0]?.handle ?? null
}

/**
 * Ativa o perfil ou troca o @apelido (já normalizado e conferido por handleProblem). Devolve "taken" quando o
 * @apelido é de outra conta. `created`: o perfil não existia.
 */
export async function saveHandle(userId: string, handle: string): Promise<{ created: boolean } | "taken"> {
  const sql = db()
  const owner = (await sql`SELECT "userId" FROM profiles WHERE handle = ${handle}`) as { userId: string }[]
  if (owner[0] && owner[0].userId !== userId) return "taken"
  try {
    const rows = (await sql`
      INSERT INTO profiles ("userId", handle) VALUES (${userId}, ${handle})
      ON CONFLICT ("userId") DO UPDATE SET handle = EXCLUDED.handle, "updatedAt" = now()
      RETURNING (xmax = 0) AS created
    `) as { created: boolean }[]
    return { created: rows[0]?.created === true }
  } catch (error) {
    // Duas contas pedindo o mesmo @apelido ao mesmo tempo: o índice único decide.
    if ((error as { code?: string }).code === "23505") return "taken"
    throw error
  }
}

/** Desativa o perfil: some do feed e da página, e quem seguia deixa de seguir. Devolve se havia perfil. */
export async function removeProfile(userId: string): Promise<boolean> {
  const sql = db()
  const [, removed] = (await sql.transaction([
    sql`DELETE FROM follows WHERE "followedId" = ${userId}`,
    sql`DELETE FROM profiles WHERE "userId" = ${userId} RETURNING "userId"`,
  ])) as [unknown, { userId: string }[]]
  return removed.length > 0
}

/** Perfil público pelo @apelido, com as contagens e se `viewer` segue. Null: não existe. */
export async function getPublicProfile(
  handle: string,
  viewer: string | null,
): Promise<(PublicProfile & { userId: string }) | null> {
  if (!HANDLE_PATTERN.test(handle)) return null
  const rows = (await db()`
    SELECT p."userId", p.handle, u.name,
      (SELECT count(*) FROM follows f WHERE f."followedId" = p."userId") AS "followerCount",
      (SELECT count(*) FROM follows f JOIN profiles fp ON fp."userId" = f."followedId"
        WHERE f."followerId" = p."userId") AS "followingCount",
      (SELECT count(*) FROM stickers s WHERE s."userId" = p."userId" AND NOT s."isPrivate" AND s."hiddenAt" IS NULL) AS "stickerCount",
      EXISTS (SELECT 1 FROM follows f WHERE f."followerId" = ${viewer}::text AND f."followedId" = p."userId") AS following
    FROM profiles p JOIN "user" u ON u.id = p."userId"
    WHERE p.handle = ${handle}
  `) as {
    userId: string
    handle: string
    name: string | null
    followerCount: number | string
    followingCount: number | string
    stickerCount: number | string
    following: boolean
  }[]
  const row = rows[0]
  if (!row) return null
  return {
    userId: row.userId,
    handle: row.handle,
    name: displayName(row.name),
    followerCount: Number(row.followerCount) || 0,
    followingCount: Number(row.followingCount) || 0,
    stickerCount: Number(row.stickerCount) || 0,
    following: row.following === true,
    mine: row.userId === viewer,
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
