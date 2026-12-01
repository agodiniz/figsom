import { createHmac, timingSafeEqual } from "node:crypto"

/**
 * AbacatePay, API v2: Pix do checkout transparente e verificação do webhook.
 * https://docs.abacatepay.com/pages/transparents/create
 * https://docs.abacatepay.com/pages/webhooks/security
 */

const API = "https://api.abacatepay.com/v2"

/**
 * Chave pública com que a AbacatePay assina o corpo de todo webhook (HMAC-SHA256, base64).
 * É a mesma para todas as contas e está na documentação, então não é segredo. Quem prova a origem é o secret.
 */
const SIGNATURE_KEY =
  "t9dXRhHHo3yDEj5pVDYz0frf7q6bMKyMRmxxCPIPp3RCplBfXRxqlC6ZpiWmOqj4L63qEaeUOtrCI8P0VMUgo6iIga2ri9ogaHFs0WIIywSMg0q7RmBfybe1E5XJcfC4IW3alNqym0tXoAKkzvfEjZxV6bE0oG2zJrNNYmUCKZyV0KZ3JS8Votf9EAWWYdiDkMkpbMdPggfh1EqHlVkMiTady6jOR3hyzGEHrIz2Ret0xHKMbiqkr9HS1JhNHDX9"

export function abacateApiKey() {
  const key = process.env.ABACATEPAY_API_KEY?.trim()
  return key ? key : null
}

export function abacateWebhookSecret() {
  const secret = process.env.ABACATEPAY_WEBHOOK_SECRET?.trim()
  return secret ? secret : null
}

/** Chave do Modo Teste. Os eventos e cobranças dela chegam com devMode: true. */
export function isDevKey(key: string) {
  return key.startsWith("abc_dev_")
}

export function safeEqual(a: string, b: string) {
  const left = Buffer.from(a, "utf8")
  const right = Buffer.from(b, "utf8")
  return left.length === right.length && timingSafeEqual(left, right)
}

export function signWebhookBody(rawBody: string) {
  return createHmac("sha256", SIGNATURE_KEY).update(rawBody, "utf8").digest("base64")
}

/** Confere o secret (header X-Webhook-Secret ou ?webhookSecret=) e a assinatura do corpo cru. */
export function verifyWebhook(input: {
  rawBody: string
  secret: string | null
  signature: string | null
  expectedSecret: string
}) {
  if (!input.secret || !input.signature) return false
  if (!safeEqual(input.secret, input.expectedSecret)) return false
  return safeEqual(signWebhookBody(input.rawBody), input.signature)
}

export type PaymentEvent = {
  id: string
  event: string
  devMode: boolean
  pixId: string
  amountCents: number
  status: string
  orderId: string | null
}

/**
 * Lê o que importa de um evento transparent.* (o Pix criado por /transparents/create).
 * Sem schema rígido: a AbacatePay pode acrescentar campos. Devolve null para outros eventos.
 */
export function parsePaymentEvent(rawBody: string): PaymentEvent | null {
  let body: unknown
  try {
    body = JSON.parse(rawBody)
  } catch {
    return null
  }
  if (!isRecord(body) || typeof body.event !== "string" || !body.event.startsWith("transparent.")) return null
  const data = isRecord(body.data) ? body.data : null
  const charge = data && isRecord(data.transparent) ? data.transparent : null
  if (!charge || typeof charge.id !== "string" || typeof charge.amount !== "number") return null
  const metadata = isRecord(charge.metadata) ? charge.metadata : {}
  const orderId = typeof metadata.orderId === "string" ? metadata.orderId : typeof charge.externalId === "string" ? charge.externalId : null
  return {
    id: typeof body.id === "string" ? body.id : "",
    event: body.event,
    devMode: body.devMode === true || charge.devMode === true,
    pixId: charge.id,
    amountCents: charge.amount,
    status: typeof charge.status === "string" ? charge.status : "",
    orderId,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export class AbacateError extends Error {}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const key = abacateApiKey()
  if (!key) throw new AbacateError("ABACATEPAY_API_KEY não está definida.")
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...init.headers },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  })
  const body = (await response.json().catch(() => null)) as { data?: T; error?: unknown } | null
  if (!response.ok || !body?.data) {
    const reason = typeof body?.error === "string" ? body.error : `HTTP ${response.status}`
    throw new AbacateError(`AbacatePay ${path}: ${reason}`)
  }
  return body.data
}

export type PixCharge = {
  id: string
  amount: number
  status: string
  devMode: boolean
  brCode: string
  brCodeBase64: string
  expiresAt: string
}

export function createPixCharge(input: { amountCents: number; description: string; orderId: string; expiresIn: number }) {
  return call<PixCharge>("/transparents/create", {
    method: "POST",
    body: JSON.stringify({
      method: "PIX",
      data: {
        amount: input.amountCents,
        description: input.description,
        expiresIn: input.expiresIn,
        externalId: input.orderId,
        metadata: { orderId: input.orderId },
      },
    }),
  })
}

export function checkPixCharge(pixId: string) {
  return call<{ id: string; status: string; expiresAt: string }>(
    `/transparents/check?id=${encodeURIComponent(pixId)}`,
  )
}
