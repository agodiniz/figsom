import type { getSql } from "@/lib/db"
import { clientAddress } from "@/lib/rate-limit"
import { safeErrorMessage } from "@/lib/sanitize"

/**
 * Registro de quem publicou: IP, junto com a data e hora em "createdAt". O Marco Civil da Internet (art. 15)
 * pede que o site guarde esses registros por 6 meses, para entregar só com ordem judicial. Depois disso o IP é
 * apagado (LGPD: não guardar além do necessário).
 */
export function publisherAddress(request: Request) {
  const address = clientAddress(request.headers)
  return address === "local" ? null : address.slice(0, 64)
}

export function forgetOldPublisherAddresses(sql: NonNullable<ReturnType<typeof getSql>>) {
  if (Math.random() >= 0.02) return
  void sql`
    UPDATE stickers SET "publisherIp" = NULL
    WHERE "publisherIp" IS NOT NULL AND "createdAt" < NOW() - INTERVAL '6 months'
  `.catch((error: unknown) => console.error("forget publisher ip failed", safeErrorMessage(error)))
}
