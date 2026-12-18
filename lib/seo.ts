import { unstable_rethrow } from "next/navigation"
import { categoryLabel, CATEGORIES, type CategorySlug } from "@/lib/categories"
import { getSql } from "@/lib/db"
import { BRAND_NAME } from "@/lib/brand"
import { isValidTitle, safeErrorMessage } from "@/lib/sanitize"
import type { Sticker } from "@/lib/types"

/**
 * Regras de SEO das páginas públicas: o que entra no sitemap, o que o Google pode indexar e os textos de busca.
 * Toda figurinha pública, no ar e com o arquivo no R2 entra no índice. As antigas, sem nome, ganham um nome
 * automático (stickerName), para cada página ter o seu título.
 */

/** Limite do Google por arquivo de sitemap. */
export const SITEMAP_MAX_URLS = 50_000

/** Figurinhas por página de categoria. */
export const CATEGORY_PAGE_SIZE = 60

/** Endereço das páginas de categoria: /figurinhas-com-audio/<slug>. */
export const CATEGORY_BASE_PATH = "/figurinhas-com-audio"

export function categoryPath(slug: string) {
  return `${CATEGORY_BASE_PATH}/${slug}`
}

/** Texto de cada página de categoria: o título (H1) e a introdução, escritos para quem busca no Google. */
export const CATEGORY_COPY: Record<CategorySlug, { heading: string; intro: string }> = {
  "natal-acervo": {
    heading: "Figurinhas de Natal com som",
    intro:
      "Figurinhas de Natal com áudio para mandar no grupo da família: toque para ouvir e receba no WhatsApp, prontas para usar.",
  },
  memes: {
    heading: "Figurinhas de memes com áudio",
    intro:
      "Os memes mais famosos do Brasil em figurinhas com som para o WhatsApp: o áudio toca junto com o vídeo, do jeito que você lembra.",
  },
  reacoes: {
    heading: "Figurinhas de reação com áudio",
    intro:
      "Risada, susto, deboche e indignação: figurinhas com som para responder qualquer mensagem no WhatsApp sem digitar nada.",
  },
  "bom-dia": {
    heading: "Figurinhas de bom dia com áudio",
    intro:
      "Bom dia, boa tarde e boa noite com som para mandar no grupo da família e dos amigos. Ouça e receba no seu WhatsApp.",
  },
  amor: {
    heading: "Figurinhas de amor com áudio",
    intro: "Figurinhas românticas com som para mandar para quem você ama: declarações, músicas e frases fofas para o WhatsApp.",
  },
  futebol: {
    heading: "Figurinhas de futebol com áudio",
    intro: "Gols, narrações, zoeiras de torcida e bordões de jogador em figurinhas com som para o WhatsApp.",
  },
  musica: {
    heading: "Figurinhas de música com áudio",
    intro: "Trechos de músicas, refrões e hits do momento em figurinhas com som para mandar no WhatsApp.",
  },
  "filmes-series": {
    heading: "Figurinhas de filmes e séries com áudio",
    intro: "Falas marcantes de filmes, séries e novelas em figurinhas com som para o WhatsApp.",
  },
  desenhos: {
    heading: "Figurinhas de desenhos e anime com áudio",
    intro: "Personagens de desenho animado e anime com a voz original, em figurinhas com som para o WhatsApp.",
  },
  animais: {
    heading: "Figurinhas de animais com áudio",
    intro: "Gatos, cachorros e bichos engraçados com som em figurinhas para mandar no WhatsApp.",
  },
  outros: {
    heading: "Outras figurinhas com áudio",
    intro: "Figurinhas com som de tudo um pouco, criadas por quem usa o site, para ouvir e mandar no WhatsApp.",
  },
}

/** Nome da figurinha nas páginas e na busca. Sem nome (antigas), a categoria e o começo do id a distinguem. */
export function stickerName(sticker: Pick<Sticker, "id" | "title" | "category">) {
  const title = sticker.title?.trim() ?? null
  if (isValidTitle(title)) return title
  const label = categoryLabel(sticker.category)
  const theme = label && label !== "Outros" ? label : "Figurinha"
  return `${theme} #${sticker.id.slice(0, 8)}`
}

/** Descrição da página da figurinha: única para cada uma, com o nome e a categoria. */
export function stickerDescription(sticker: Pick<Sticker, "id" | "title" | "category">) {
  const label = categoryLabel(sticker.category)
  const name = stickerName(sticker)
  const theme = label && label !== "Outros" ? ` de ${label.toLowerCase()}` : ""
  return `Figurinha com áudio “${name}”${theme} para WhatsApp. Ouça o som, receba grátis no seu WhatsApp ou salve num pacote.`
}

/** Duração em ISO 8601 (PT4S), como o schema.org pede. */
function isoDuration(seconds: number) {
  const whole = Math.max(1, Math.round(seconds))
  return `PT${whole}S`
}

/** Dados estruturados (schema.org VideoObject) da figurinha, para o Google mostrar nos resultados de vídeo. */
export function stickerJsonLd(sticker: Sticker, pageUrl: string) {
  const name = stickerName(sticker)
  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name,
    description: stickerDescription(sticker),
    thumbnailUrl: [sticker.thumbnailUrl],
    contentUrl: sticker.videoUrl,
    uploadDate: sticker.createdAt,
    duration: isoDuration(sticker.duration),
    url: pageUrl,
    inLanguage: "pt-BR",
    ...(categoryLabel(sticker.category) ? { genre: categoryLabel(sticker.category) } : {}),
  }
}

/** JSON para dentro de <script type="application/ld+json">: sem "<" cru, que fecharia a tag. */
export function jsonLdScript(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c")
}

/** Dados da home para o Google mostrar o nome do site. */
export function websiteJsonLd(siteUrl: string) {
  return { "@context": "https://schema.org", "@type": "WebSite", name: BRAND_NAME, url: `${siteUrl}/`, inLanguage: "pt-BR" }
}

/** O Next escreve o sitemap sem escapar os textos: um "&" no nome quebraria o XML inteiro. */
export function escapeXml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

type SitemapStickerRow = {
  id: string
  title: string | null
  category: string | null
  thumbnailUrl: string
  videoUrl: string
  duration: number | string
  createdAt: string | Date
}

export type SitemapSticker = Omit<SitemapStickerRow, "duration" | "createdAt"> & { duration: number; lastModified: Date }

/** Figurinhas do sitemap: as públicas no ar, das mais novas para as mais antigas. */
export async function sitemapStickers(limit = SITEMAP_MAX_URLS): Promise<SitemapSticker[]> {
  const sql = getSql()
  if (!sql) return []
  try {
    const rows = (await sql`
      SELECT id, title, category, "thumbnailUrl", "videoUrl", duration, "createdAt"
      FROM stickers
      WHERE NOT "isPrivate" AND "hiddenAt" IS NULL
        AND "videoUrl" NOT LIKE '%.public.blob.vercel-storage.com/%'
      ORDER BY "createdAt" DESC
      LIMIT ${limit}
    `) as SitemapStickerRow[]
    return rows.map(({ duration, createdAt, ...row }) => ({
      ...row,
      duration: Number(duration),
      lastModified: new Date(createdAt),
    }))
  } catch (error) {
    unstable_rethrow(error)
    console.error("sitemapStickers failed", safeErrorMessage(error))
    return []
  }
}

export type CategorySticker = Pick<Sticker, "id" | "title" | "category" | "thumbnailUrl" | "duration">

/** Endereço da página N de uma categoria: a primeira é o da própria categoria. */
export function categoryPagePath(slug: string, page: number) {
  return page <= 1 ? categoryPath(slug) : `${categoryPath(slug)}/${page}`
}

/**
 * Figurinhas de uma página de categoria: as mais mandadas primeiro, depois as mais novas. A ordem é fixa (sem a
 * mistura do feed) para o Google ver a mesma página a cada visita. As páginas seguintes dão um link a todas; as sem
 * categoria entram em "outros".
 */
export async function categoryStickers(
  category: CategorySlug,
  page = 1,
): Promise<{ stickers: CategorySticker[]; total: number }> {
  const empty = { stickers: [], total: 0 }
  const sql = getSql()
  if (!sql) return empty
  try {
    const rows = (await sql`
      SELECT id, title, category, "thumbnailUrl", duration, count(*) OVER () AS total
      FROM stickers
      WHERE NOT "isPrivate" AND "hiddenAt" IS NULL
        AND (category = ${category} OR (${category} = 'outros' AND category IS NULL))
        AND "videoUrl" NOT LIKE '%.public.blob.vercel-storage.com/%'
      ORDER BY (SELECT count(*) FROM sticker_sends s WHERE s."stickerId" = stickers.id) DESC, "createdAt" DESC, id
      LIMIT ${CATEGORY_PAGE_SIZE} OFFSET ${(page - 1) * CATEGORY_PAGE_SIZE}
    `) as (Omit<CategorySticker, "duration"> & { duration: number | string; total: number | string })[]
    return {
      total: Number(rows[0]?.total ?? 0),
      stickers: rows.map(({ id, title, category, thumbnailUrl, duration }) => ({
        id,
        title,
        category,
        thumbnailUrl,
        duration: Number(duration),
      })),
    }
  } catch (error) {
    unstable_rethrow(error)
    console.error("categoryStickers failed", safeErrorMessage(error))
    return empty
  }
}

export const INDEXABLE_CATEGORIES = CATEGORIES.map((category) => category.slug)
