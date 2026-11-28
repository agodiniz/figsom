const GUI = "br.gov.bcb.pix"

export function crc16(payload: string) {
  let crc = 0xffff
  for (let index = 0; index < payload.length; index += 1) {
    crc ^= payload.charCodeAt(index) << 8
    for (let bit = 0; bit < 8; bit += 1) {
      if (crc & 0x8000) crc = ((crc << 1) ^ 0x1021) & 0xffff
      else crc = (crc << 1) & 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0")
}

export function normalizePixText(value: string | undefined, fallback: string, max: number) {
  const cleaned = (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim()
  const base = cleaned.length > 0 ? cleaned : fallback
  return base.slice(0, max)
}

export function normalizePixKey(value: string) {
  return value.trim().replace(/\s+/g, "")
}

export function parsePixAmount(raw: string | null): { ok: true; amount: number | null } | { ok: false; error: string } {
  if (raw == null || raw.trim() === "") return { ok: true, amount: null }
  const normalized = raw.trim().replace(",", ".")
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return { ok: false, error: "Valor inválido." }
  }
  const amount = Math.round(Number(normalized) * 100) / 100
  if (amount < 1 || amount > 500) {
    return { ok: false, error: "Escolhe um valor entre R$ 1 e R$ 500." }
  }
  return { ok: true, amount }
}

function tlv(id: string, value: string) {
  if (value.length > 99) {
    throw new Error(`Campo Pix ${id} longo demais.`)
  }
  return `${id}${value.length.toString().padStart(2, "0")}${value}`
}

export function buildPixPayload(options: {
  key: string
  name?: string
  city?: string
  amount?: number | null
}) {
  const key = normalizePixKey(options.key)
  if (!key || key.length > 77 || !/^[\x20-\x7E]+$/.test(key)) {
    throw new Error("Chave Pix inválida.")
  }
  const merchant = tlv("00", GUI) + tlv("01", key)
  const amount =
    options.amount != null && options.amount > 0 ? tlv("54", options.amount.toFixed(2)) : ""
  const body =
    tlv("00", "01") +
    tlv("01", "11") +
    tlv("26", merchant) +
    tlv("52", "0000") +
    tlv("53", "986") +
    amount +
    tlv("58", "BR") +
    tlv("59", normalizePixText(options.name, "FIGSOM", 25)) +
    tlv("60", normalizePixText(options.city, "SAO PAULO", 15)) +
    tlv("62", tlv("05", "***")) +
    "6304"
  return body + crc16(body)
}
