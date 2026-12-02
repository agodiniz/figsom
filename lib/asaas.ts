import { safeEqual } from "@/lib/abacatepay"

/**
 * Asaas, API v3: Pix por QR Code estático com valor fixo e uso único, e verificação do webhook.
 * O QR estático não pede cliente nem CPF. Quando alguém paga, o Asaas cria a cobrança sozinho, com
 * pixQrCodeId apontando para o QR, e avisa pelo webhook (PAYMENT_RECEIVED).
 * https://docs.asaas.com/reference/criar-qrcode-estatico
 * https://docs.asaas.com/docs/receba-eventos-do-asaas-no-seu-endpoint-de-webhook
 */

/** Prefixo do pixId guardado em credit_orders, para saber de qual provedor é o pedido. */
export const ASAAS_PIX_PREFIX = "asaas:"

export function asaasApiKey() {
  const key = process.env.ASAAS_API_KEY?.trim()
  return key ? key : null
}

export function asaasWebhookToken() {
  const token = process.env.ASAAS_WEBHOOK_TOKEN?.trim()
  return token ? token : null
}

/** Chave do sandbox ($aact_hmlg_...). A de produção começa com $aact_prod_. */
export function isAsaasSandboxKey(key: string) {
  return !key.startsWith("$aact_prod_")
}

function apiBase(key: string) {
  return isAsaasSandboxKey(key) ? "https://api-sandbox.asaas.com/v3" : "https://api.asaas.com/v3"
}

export function asaasPixId(qrCodeId: string) {
  return `${ASAAS_PIX_PREFIX}${qrCodeId}`
}

export function isAsaasPixId(pixId: string) {
  return pixId.startsWith(ASAAS_PIX_PREFIX)
}

/** Confere o header asaas-access-token com o token cadastrado no webhook. */
export function verifyAsaasWebhook(token: string | null, expected: string) {
  return token !== null && safeEqual(token, expected)
}

export type AsaasPaymentEvent = {
  id: string
  event: string
  paymentId: string
  /** Id do QR estático que originou o pagamento, já com o prefixo de credit_orders. */
  pixId: string | null
  amountCents: number
  status: string
}

/** Lê o que importa de um evento PAYMENT_*. Devolve null para outros eventos ou corpo inválido. */
export function parseAsaasEvent(rawBody: string): AsaasPaymentEvent | null {
  let body: unknown
  try {
    body = JSON.parse(rawBody)
  } catch {
    return null
  }
  if (!isRecord(body) || typeof body.event !== "string" || !body.event.startsWith("PAYMENT_")) return null
  const payment = isRecord(body.payment) ? body.payment : null
  if (!payment || typeof payment.id !== "string" || typeof payment.value !== "number") return null
  const qrCodeId = typeof payment.pixQrCodeId === "string" && payment.pixQrCodeId ? payment.pixQrCodeId : null
  return {
    id: typeof body.id === "string" ? body.id : "",
    event: body.event,
    paymentId: payment.id,
    pixId: qrCodeId ? asaasPixId(qrCodeId) : null,
    amountCents: Math.round(payment.value * 100),
    status: typeof payment.status === "string" ? payment.status : "",
  }
}

/** Status de cobrança que já significam dinheiro pago. */
export function isAsaasPaidStatus(status: string) {
  return status === "RECEIVED" || status === "CONFIRMED" || status === "RECEIVED_IN_CASH"
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export class AsaasError extends Error {}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const key = asaasApiKey()
  if (!key) throw new AsaasError("ASAAS_API_KEY não está definida.")
  const response = await fetch(`${apiBase(key)}${path}`, {
    ...init,
    headers: {
      access_token: key,
      "Content-Type": "application/json",
      "User-Agent": "figsom/1.0",
      ...init.headers,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  })
  const body = (await response.json().catch(() => null)) as
    | (T & { errors?: { description?: string }[] })
    | null
  if (!response.ok || !body) {
    const reason = body?.errors?.[0]?.description ?? `HTTP ${response.status}`
    throw new AsaasError(`Asaas ${path.split("?")[0]}: ${reason}`)
  }
  return body
}

let cachedAddressKey: string | null = null

/** Chave Pix ativa da conta, que recebe o dinheiro do QR. ASAAS_PIX_KEY fixa uma quando há mais de uma. */
async function addressKey() {
  const fixed = process.env.ASAAS_PIX_KEY?.trim()
  if (fixed) return fixed
  if (cachedAddressKey) return cachedAddressKey
  const list = await call<{ data?: { key?: string; status?: string }[] }>("/pix/addressKeys?status=ACTIVE&limit=1")
  const key = list.data?.find((item) => item.status === "ACTIVE" && item.key)?.key
  if (!key) throw new AsaasError("A conta Asaas não tem chave Pix ativa.")
  cachedAddressKey = key
  return key
}

export type AsaasPix = { pixId: string; brCode: string; qrCode: string; expiresAt: string }

export async function createAsaasPix(input: {
  amountCents: number
  description: string
  orderId: string
  expiresIn: number
}): Promise<AsaasPix> {
  const expiresAt = new Date(Date.now() + input.expiresIn * 1000).toISOString()
  const qr = await call<{ id: string; encodedImage: string; payload: string }>("/pix/qrCodes/static", {
    method: "POST",
    body: JSON.stringify({
      addressKey: await addressKey(),
      value: input.amountCents / 100,
      description: input.description,
      format: "ALL",
      expirationSeconds: input.expiresIn,
      allowsMultiplePayments: false,
      externalReference: input.orderId,
    }),
  })
  if (!qr.id || !qr.payload || !qr.encodedImage) throw new AsaasError("Asaas /pix/qrCodes/static: resposta sem QR.")
  return {
    pixId: asaasPixId(qr.id),
    brCode: qr.payload,
    qrCode: `data:image/png;base64,${qr.encodedImage}`,
    expiresAt,
  }
}

/**
 * Procura a cobrança que o Asaas criou para o QR. Devolve PAID com o valor pago, ou PENDING enquanto
 * ninguém pagou. Confere pixQrCodeId aqui também, para não depender do filtro da API.
 */
export async function checkAsaasPix(pixId: string): Promise<{ status: "PAID" | "PENDING"; amountCents: number }> {
  const qrCodeId = pixId.slice(ASAAS_PIX_PREFIX.length)
  const list = await call<{ data?: { pixQrCodeId?: string; status?: string; value?: number; deleted?: boolean }[] }>(
    `/payments?pixQrCodeId=${encodeURIComponent(qrCodeId)}&limit=100`,
  )
  const paid = list.data?.find(
    (payment) =>
      payment.pixQrCodeId === qrCodeId && !payment.deleted && isAsaasPaidStatus(payment.status ?? "") && typeof payment.value === "number",
  )
  return paid ? { status: "PAID", amountCents: Math.round((paid.value as number) * 100) } : { status: "PENDING", amountCents: 0 }
}
