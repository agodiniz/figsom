import { initBotId } from "botid/client/core"
import { BOT_PROTECTED_ROUTES } from "@/lib/bot-routes"

// Desafio invisível do Vercel BotID nos pedidos que robôs mais abusam (lib/bot-routes.ts).
initBotId({ protect: BOT_PROTECTED_ROUTES })
