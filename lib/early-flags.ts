import { BOT_BACK_KEY, BOT_BACK_UNTIL } from "@/lib/bot-back"

/**
 * Vai embutido no <head>, antes do <body>: o aviso de cookies e a faixa "o bot voltou" vêm no HTML do servidor (assim
 * aparecem na primeira pintura e não empurram a página depois), e este script marca no <html> quem já respondeu ou
 * fechou. O CSS (globals.css) esconde o que está marcado, sem piscar. Mesmas chaves de lib/consent.ts e
 * components/pwa/bot-back-notice.tsx.
 */
export const EARLY_FLAGS_SCRIPT = `(function(){var d=document.documentElement;try{var c=localStorage.getItem("figsom-consent");if(c==="essential"||c==="measurement")d.setAttribute("data-consent",c);if(Date.now()>${BOT_BACK_UNTIL}||localStorage.getItem(${JSON.stringify(BOT_BACK_KEY)})==="1")d.setAttribute("data-bot-back","off")}catch(e){}})()`
