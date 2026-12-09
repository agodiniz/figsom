/** Endereço público do site: o domínio de produção da Vercel, ou o servidor local no desenvolvimento. */
export const SITE_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:43123"

/** Código da meta tag de verificação do Google Search Console. */
export const GOOGLE_SITE_VERIFICATION = "xkKlNv2Ry6wAKNQWmRA0ndecWYBNiU3zYw4GKnVWqaw"
