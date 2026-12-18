import type { MetadataRoute } from "next"
import { SITE_URL } from "@/lib/site-url"

/**
 * As capas (/m/) ficam liberadas: são as imagens dos resultados de busca e de vídeo.
 * O Google pode rastrear as páginas públicas (landing, feed, figurinhas, categorias, criar e textos legais).
 * Ficam de fora a API, as páginas de conta e os links de convite e de WhatsApp, que não servem para a busca e
 * gastariam o tempo que o Google dedica ao site.
 * O robô de IA da Meta (meta-externalagent) fica de fora: coleta para treinar modelos e chegou a ser quase metade das
 * visitas às figurinhas. A prévia de link do WhatsApp usa outro robô (facebookexternalhit), que segue liberado.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "meta-externalagent", disallow: "/" },
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/convite/",
          "/whatsapp/",
          "/carteira",
          "/creditos",
          "/convidar",
          "/entrar",
          "/cadastro",
          "/esqueci-senha",
          "/redefinir-senha",
          // "$": só a página exata. Sem ele, "/figurinhas" bloquearia também /figurinhas-com-audio.
          "/figurinhas$",
          "/inicio",
          "/pacotes",
          "/feed?q=",
          "/explorar?q=",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  }
}
