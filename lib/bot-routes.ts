/**
 * Pedidos que passam pelo BotID. O navegador (instrumentation-client.ts) prepara estes e o servidor confere
 * (lib/bot-check.ts e o plugin captcha em lib/auth.ts). Rota nova aqui precisa da checagem no servidor também.
 */
export const BOT_PROTECTED_ROUTES = [
  { path: "/api/auth/sign-up/email", method: "POST" },
  { path: "/api/auth/sign-in/email", method: "POST" },
  { path: "/api/auth/request-password-reset", method: "POST" },
  { path: "/api/auth/send-verification-email", method: "POST" },
  { path: "/api/auth/whatsapp/enter", method: "POST" },
  { path: "/api/entrar", method: "POST" },
  { path: "/api/stickers", method: "POST" },
  { path: "/api/stickers", method: "GET" },
  { path: "/api/stickers/*/denunciar", method: "POST" },
  { path: "/api/stickers/*/comentarios", method: "POST" },
  { path: "/api/stickers/*/comentarios/*/denunciar", method: "POST" },
  { path: "/api/link-video", method: "POST" },
  { path: "/api/remocao", method: "POST" },
  { path: "/api/perfil/imagem", method: "PUT" },
  { path: "/api/perfis/*/denunciar", method: "POST" },
]

/** Rotas do Better Auth (sem o /api/auth) que o plugin captcha confere. */
export const BOT_PROTECTED_AUTH_PATHS = BOT_PROTECTED_ROUTES.filter((route) => route.path.startsWith("/api/auth/")).map(
  (route) => route.path.slice("/api/auth".length),
)
