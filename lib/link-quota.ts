/**
 * Cota diária de criação por link no site, separada da de envio. A conta divide o contador com o bot (mesmo hash,
 * bot/src/shared-limits.ts); sem conta, conta o aparelho (cookie assinado) com um teto folgado por IP. Só servidor.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto"
import { getSql } from "@/lib/db"
import { safeErrorMessage } from "@/lib/sanitize"

export function linkKeyHash(subject: string) {
  return createHash("sha256").update(`figsom-link:${subject}`).digest("hex")
}

export const DEVICE_COOKIE = "figsom_aparelho"

function sign(id: string) {
  return createHmac("sha256", process.env.BETTER_AUTH_SECRET || "figsom-aparelho").update(id).digest("base64url")
}

/** O id do aparelho no cookie, se a assinatura confere. Quem apaga o cookie ganha outro, e cai no teto por IP. */
export function readDevice(cookieHeader: string | null): string | null {
  const raw = (cookieHeader ?? "")
    .split(/;\s*/)
    .find((part) => part.startsWith(`${DEVICE_COOKIE}=`))
    ?.slice(DEVICE_COOKIE.length + 1)
  const [id, signature] = (raw ?? "").split(".")
  if (!id || !signature || !/^[0-9a-f-]{36}$/.test(id)) return null
  const expected = Buffer.from(sign(id))
  const given = Buffer.from(signature)
  return given.length === expected.length && timingSafeEqual(given, expected) ? id : null
}

export function newDevice() {
  const id = crypto.randomUUID()
  return { id, cookie: `${id}.${sign(id)}` }
}

export type LinkSlot = { ok: true; release: () => Promise<void> } | { ok: false }

const FREE: LinkSlot = { ok: true, release: async () => undefined }

/** Reserva uma vaga de hoje. Sem banco, deixa passar: o limite por pedidos da rota continua valendo. */
export async function takeLink(subject: string, max: number): Promise<LinkSlot> {
  const sql = getSql()
  if (!sql) return FREE
  const key = linkKeyHash(subject)
  try {
    const rows = await sql`SELECT figsom_take_daily('link-dia', ${key}, ${max}) AS at`
    const at = rows[0]?.at as string | null | undefined
    if (!at) return { ok: false }
    return {
      ok: true,
      release: async () => {
        await sql`DELETE FROM bot_hits WHERE bucket = 'link-dia' AND "keyHash" = ${key} AND at = ${at}::timestamptz`.catch(
          (error) => console.error("link release failed", safeErrorMessage(error)),
        )
      },
    }
  } catch (error) {
    console.error("link quota failed", safeErrorMessage(error))
    return FREE
  }
}
