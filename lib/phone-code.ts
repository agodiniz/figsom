/** Partes da confirmação do WhatsApp que o navegador também usa (sem dependências de servidor). */

export const PHONE_CODE_PREFIX = "CONFIRMAR-"

export function phoneConfirmText(code: string) {
  return `Quero confirmar meu WhatsApp na minha conta ✅ ${PHONE_CODE_PREFIX}${code}`
}

/** "5511912345678" → "(11) 91234-5678". */
export function displayPhone(phone: string | null) {
  if (!phone) return null
  const digits = phone.startsWith("55") ? phone.slice(2) : phone
  if (digits.length !== 11) return phone
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
}
