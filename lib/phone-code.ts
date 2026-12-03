/** Partes da confirmação do WhatsApp que o navegador também usa (sem dependências de servidor). */

export const PHONE_CODE_PREFIX = "CONFIRMAR-"

/**
 * Mensagem que a pessoa envia ao bot. Diz o que fazer para quem cai no WhatsApp sem contexto. O bot só procura
 * "CONFIRMAR-<código>" no texto (bot/src/request.ts), então o resto pode mudar sem mexer no bot.
 */
export function phoneConfirmText(code: string) {
  return `Oi! Quero confirmar este WhatsApp na minha conta ✅ (é só enviar esta mensagem) ${PHONE_CODE_PREFIX}${code}`
}

/** "5511912345678" → "(11) 91234-5678". */
export function displayPhone(phone: string | null) {
  if (!phone) return null
  const digits = phone.startsWith("55") ? phone.slice(2) : phone
  if (digits.length !== 11) return phone
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
}
