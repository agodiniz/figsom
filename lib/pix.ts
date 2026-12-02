import { abacateApiKey, checkPixCharge, createPixCharge, isDevKey } from "@/lib/abacatepay"
import { asaasApiKey, checkAsaasPix, createAsaasPix, isAsaasPixId, isAsaasSandboxKey } from "@/lib/asaas"

/**
 * Provedor do Pix dos créditos. Asaas quando ASAAS_API_KEY existe, senão AbacatePay.
 * Pedidos antigos continuam sendo conferidos no provedor que os criou (o pixId do Asaas tem prefixo).
 */
export type PixProvider = "asaas" | "abacatepay"

export function pixProvider(): PixProvider | null {
  if (asaasApiKey()) return "asaas"
  if (abacateApiKey()) return "abacatepay"
  return null
}

/** "pelo Asaas" ou "pela AbacatePay", para o texto da loja. */
export function pixProcessedBy() {
  return pixProvider() === "abacatepay" ? "pela AbacatePay" : "pelo Asaas"
}

/** Se o provedor ativo está em teste (sandbox / Modo Teste). */
export function pixDevMode() {
  const asaas = asaasApiKey()
  if (asaas) return isAsaasSandboxKey(asaas)
  const abacate = abacateApiKey()
  return abacate ? isDevKey(abacate) : false
}

export type CreatedPix = { pixId: string; brCode: string; qrCode: string; expiresAt: string }

export async function createPix(input: {
  amountCents: number
  description: string
  orderId: string
  expiresIn: number
}): Promise<CreatedPix> {
  if (pixProvider() === "asaas") return createAsaasPix(input)
  const pix = await createPixCharge(input)
  return { pixId: pix.id, brCode: pix.brCode, qrCode: pix.brCodeBase64, expiresAt: pix.expiresAt }
}

export type PixCheck = { status: "PAID" | "PENDING" | "EXPIRED"; amountCents: number | null }

/** Status remoto do Pix. amountCents null quando o provedor não informa: usa-se o valor do pedido. */
export async function checkPix(pixId: string): Promise<PixCheck> {
  if (isAsaasPixId(pixId)) {
    const remote = await checkAsaasPix(pixId)
    return { status: remote.status, amountCents: remote.status === "PAID" ? remote.amountCents : null }
  }
  const remote = await checkPixCharge(pixId)
  if (remote.status === "PAID") return { status: "PAID", amountCents: null }
  if (remote.status === "EXPIRED" || remote.status === "CANCELLED") return { status: "EXPIRED", amountCents: null }
  return { status: "PENDING", amountCents: null }
}
