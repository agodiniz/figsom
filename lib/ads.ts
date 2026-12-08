// Google AdSense. O ID de editor é público (vai no HTML de toda página e no /ads.txt).
export const ADSENSE_CLIENT = process.env.NEXT_PUBLIC_ADSENSE_CLIENT?.trim() || "ca-pub-6836903377838309"

// Só no site de produção: anúncio em preview e em localhost conta como tráfego inválido para o Google.
// NEXT_PUBLIC_ADSENSE=1 liga em outro ambiente para testar; NEXT_PUBLIC_ADSENSE=0 desliga em produção.
export const ADS_ENABLED =
  process.env.NEXT_PUBLIC_ADSENSE === "1" ||
  (process.env.NEXT_PUBLIC_ADSENSE !== "0" && process.env.VERCEL_ENV === "production")

// Cookies primários que o AdSense grava no nosso domínio. Os do domínio do Google só o próprio Google apaga.
export const ADSENSE_COOKIES = ["__gads", "__gpi", "__eoi"]
