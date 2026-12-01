import { AbacateError } from "@/lib/abacatepay"
import { CreditError } from "@/lib/credits"
import { json } from "@/lib/pack-api"
import { safeErrorMessage } from "@/lib/sanitize"

/** Traduz erros das rotas /api/creditos sem vazar detalhe da AbacatePay ou do banco. */
export function creditFailure(error: unknown, action: string) {
  if (error instanceof CreditError) return json({ error: error.message }, error.status)
  console.error(`${action} failed`, safeErrorMessage(error))
  const message =
    error instanceof AbacateError
      ? "Não deu para gerar o Pix agora. Tenta de novo daqui a pouco."
      : "Não deu certo agora. Tenta de novo daqui a pouco."
  return json({ error: message }, 502)
}
