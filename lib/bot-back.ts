/**
 * Aviso de que o bot voltou com número novo (dezembro de 2026): faixa no topo do site
 * (components/pwa/bot-back-notice.tsx), texto da faixa de ativação e e-mail (scripts/bot-voltou-email.ts).
 * O número não aparece escrito em nenhum desses avisos: só os botões do site abrem a conversa com ele.
 * Passado BOT_BACK_UNTIL, a faixa some sozinha e a de ativação volta ao texto normal. Para um próximo aviso,
 * troque a data e a BOT_BACK_KEY (a chave nova faz a faixa aparecer de novo para quem fechou a anterior).
 */

/** Até o fim do dia 14/12/2026, no horário de Brasília. */
export const BOT_BACK_UNTIL = Date.parse("2026-12-14T23:59:59-03:00")

/** Chave do "fechar" no localStorage e do envio único do e-mail (bot_notices). */
export const BOT_BACK_KEY = "bot-voltou-2026-12"

export function botBackActive(now = Date.now()) {
  return now <= BOT_BACK_UNTIL
}
