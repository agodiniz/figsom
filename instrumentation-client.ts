import { initBotId } from "botid/client/core"
import posthog from "posthog-js"
import { BOT_PROTECTED_ROUTES } from "@/lib/bot-routes"

// Desafio invisível do Vercel BotID nos pedidos que robôs mais abusam (lib/bot-routes.ts).
initBotId({ protect: BOT_PROTECTED_ROUTES })

// PostHog (analytics). Os eventos vão por /ingest, no próprio domínio (rewrites no next.config.ts),
// então a CSP continua só com 'self' e bloqueadores de anúncio não derrubam a coleta.
const posthogKey = process.env.NEXT_PUBLIC_POSTHOG_KEY
if (posthogKey) {
  try {
    posthog.init(posthogKey, {
      api_host: "/ingest",
      ui_host: process.env.NEXT_PUBLIC_POSTHOG_REGION === "eu" ? "https://eu.posthog.com" : "https://us.posthog.com",
      defaults: "2025-05-24",
      capture_exceptions: true,
      debug: process.env.NODE_ENV === "development",
    })
  } catch {
    // Analytics nunca pode quebrar o site.
  }
}
