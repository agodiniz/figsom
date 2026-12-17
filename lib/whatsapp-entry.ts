/** Partes do cadastro pelo WhatsApp que o navegador também usa (sem dependências de servidor). */

/** Chave do cadastro pelo WhatsApp. Desligada, o site segue como antes (só e-mail e senha). */
export function whatsappEntryEnabled() {
  return process.env.NEXT_PUBLIC_CADASTRO_WHATSAPP === "1"
}

export const LOGIN_CODE_PREFIX = "ENTRAR-"

/** Mensagem que a pessoa envia ao bot. O bot só procura "ENTRAR-<código>" no texto (bot/src/request.ts). */
export function loginText(code: string) {
  return `Oi! Quero entrar no site com este WhatsApp ✅ (é só enviar esta mensagem) ${LOGIN_CODE_PREFIX}${code}`
}

/**
 * botState do pedido cuja sessão já foi entregue à aba que esperava (lib/auth-whatsapp.ts, /whatsapp/handoff). A aba
 * pode pegar a sessão até HANDOFF_MINUTES depois do toque no link, e só de conta criada há até HANDOFF_ACCOUNT_MINUTES.
 */
export const HANDED_OFF = "sessao_entregue"
export const HANDOFF_MINUTES = 15
export const HANDOFF_ACCOUNT_MINUTES = 45

/** Nome de quem entrou pelo WhatsApp e ainda não escolheu um. Aparece como "Alguém" (lib/comments.ts). */
export const DEFAULT_NAME = "Sem nome"

/**
 * A tabela "user" exige e-mail. A conta criada pelo WhatsApp recebe um endereço reservado (.invalid não existe na
 * internet), que nunca aparece na tela nem recebe envio.
 */
export const PLACEHOLDER_EMAIL_DOMAIN = "whatsapp.invalid"

export function isPlaceholderEmail(email: string | null | undefined) {
  return Boolean(email?.toLowerCase().endsWith(`@${PLACEHOLDER_EMAIL_DOMAIN}`))
}

export type LoginRequestState = "aguardando" | "enviado" | "numero_diferente" | "usado" | "expirado"
