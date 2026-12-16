/** Endereço público do site: o domínio de produção da Vercel, ou o servidor local no desenvolvimento. */
export const SITE_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:43123"

/** Códigos das meta tags de verificação do Google Search Console: o do domínio oficial e o anterior. */
export const GOOGLE_SITE_VERIFICATION = [
  "io9TYSt3J6HLkU95latLwfJPk_I6ZeqVGm0G-HlHsAA",
  "xkKlNv2Ry6wAKNQWmRA0ndecWYBNiU3zYw4GKnVWqaw",
]
