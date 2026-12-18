import type { MetadataRoute } from "next"
import { cacheLife } from "next/cache"
import {
  categoryPath,
  escapeXml,
  INDEXABLE_CATEGORIES,
  sitemapStickers,
  SITEMAP_MAX_URLS,
  stickerDescription,
  stickerName,
} from "@/lib/seo"
import { SITE_URL } from "@/lib/site-url"

/** Páginas fixas que o Google deve conhecer, além das categorias e das figurinhas. */
const STATIC_PAGES: { path: string; priority: number; changeFrequency: "daily" | "weekly" | "monthly" }[] = [
  { path: "/", priority: 1, changeFrequency: "weekly" },
  { path: "/feed", priority: 0.9, changeFrequency: "daily" },
  { path: "/explorar", priority: 0.8, changeFrequency: "daily" },
  { path: "/criar", priority: 0.9, changeFrequency: "monthly" },
  { path: "/natal", priority: 0.8, changeFrequency: "weekly" },
  { path: "/figurinhas-com-audio", priority: 0.8, changeFrequency: "weekly" },
  { path: "/termos", priority: 0.1, changeFrequency: "monthly" },
  { path: "/privacidade", priority: 0.1, changeFrequency: "monthly" },
  { path: "/cookies", priority: 0.1, changeFrequency: "monthly" },
  { path: "/remocao", priority: 0.1, changeFrequency: "monthly" },
]

/**
 * /sitemap.xml: as páginas fixas, as de categoria e cada figurinha pública no ar, com o vídeo dela (ver
 * lib/seo.ts). Lido do banco no máximo uma vez por hora, então a figurinha nova entra no mesmo dia. Passando de 50 mil
 * endereços, é hora de dividir em vários arquivos com generateSitemaps.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Fica uma hora no cache compartilhado: o Google e os outros robôs pedem o sitemap várias vezes por dia, e cada
  // pedido lia todas as figurinhas do banco.
  "use cache: remote"
  cacheLife("hours")
  const fixed = STATIC_PAGES.length + INDEXABLE_CATEGORIES.length
  const stickers = await sitemapStickers(SITEMAP_MAX_URLS - fixed)
  const newest = stickers[0]?.lastModified

  return [
    ...STATIC_PAGES.map((page) => ({
      url: `${SITE_URL}${page.path === "/" ? "" : page.path}`,
      priority: page.priority,
      changeFrequency: page.changeFrequency,
      ...(page.path === "/feed" && newest ? { lastModified: newest } : {}),
    })),
    ...INDEXABLE_CATEGORIES.map((slug) => ({
      url: `${SITE_URL}${categoryPath(slug)}`,
      priority: 0.8,
      changeFrequency: "daily" as const,
    })),
    ...stickers.map((sticker) => ({
      url: `${SITE_URL}/feed/${sticker.id}`,
      lastModified: sticker.lastModified,
      priority: 0.6,
      changeFrequency: "weekly" as const,
      videos: [
        {
          title: escapeXml(stickerName(sticker)),
          thumbnail_loc: escapeXml(sticker.thumbnailUrl),
          description: escapeXml(stickerDescription(sticker)),
          content_loc: escapeXml(sticker.videoUrl),
          duration: Math.max(1, Math.round(sticker.duration)),
          publication_date: sticker.lastModified.toISOString(),
        },
      ],
    })),
  ]
}
