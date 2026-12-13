import { cacheLife } from "next/cache"
import { appConfig } from "@/lib/app-config"

/**
 * A configuração que as páginas mostram (limites e preços), em cache por um minuto: a home continua estática e uma
 * mudança no banco aparece sem deploy. Só servidor. Rotas que decidem cobrança usam appConfig().
 */
export async function publicConfig() {
  "use cache"
  cacheLife("minutes")
  const { envios, links, planos, convite } = await appConfig()
  return { envios, links, planos, convite }
}
