import { unstable_rethrow } from "next/navigation"
import { categoryLabel, CATEGORIES, type CategorySlug } from "@/lib/categories"
import { getSql } from "@/lib/db"
import { isValidTitle, safeErrorMessage, TITLE_MIN_LENGTH } from "@/lib/sanitize"
import type { Sticker } from "@/lib/types"

/**
 * Regras de SEO das páginas públicas: o que entra no sitemap, o que o Google pode indexar e os textos de busca.
 * Só figurinha pública, no ar, com o arquivo no R2 e com nome entra no índice: sem nome, a página não tem o que
 * o Google mostrar e só diluiria o site.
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

/** A página da figurinha pode ir para o índice do Google? */
export function isIndexableSticker(sticker: Pick<Sticker, "title">) {
  return isValidTitle(sticker.title?.trim() ?? null)
}

/** Descrição da página da figurinha: única para cada uma, com o nome e a categoria. */
export function stickerDescription(sticker: Pick<Sticker, "title" | "category">) {
  const label = categoryLabel(sticker.category)
  const name = sticker.title?.trim()
  if (!name) return "Figurinha com som para ouvir, receber no WhatsApp ou salvar num pacote."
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
  const name = sticker.title?.trim() || "Figurinha com áudio"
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

type SitemapStickerRow = { id: string; createdAt: string | Date }

/** Figurinhas do sitemap: as indexáveis, das mais novas para as mais antigas. */
export async function sitemapStickers(limit = SITEMAP_MAX_URLS): Promise<{ id: string; lastModified: Date }[]> {
  const sql = getSql()
  if (!sql) return []
  try {
    const rows = (await sql`
      SELECT id, "createdAt"
      FROM stickers
      WHERE NOT "isPrivate" AND "hiddenAt" IS NULL
        AND "videoUrl" NOT LIKE '%.public.blob.vercel-storage.com/%'
        AND char_length(btrim(coalesce(title, ''))) >= ${TITLE_MIN_LENGTH}
      ORDER BY "createdAt" DESC
      LIMIT ${limit}
    `) as SitemapStickerRow[]
    return rows.map((row) => ({ id: row.id, lastModified: new Date(row.createdAt) }))
  } catch (error) {
    unstable_rethrow(error)
    console.error("sitemapStickers failed", safeErrorMessage(error))
    return []
  }
}

export type CategorySticker = Pick<Sticker, "id" | "title" | "thumbnailUrl" | "duration">

/**
 * Figurinhas de uma página de categoria: as mais mandadas primeiro, depois as mais novas. A ordem é fixa (sem a
 * mistura do feed) para o Google ver a mesma página a cada visita.
 */
export async function categoryStickers(category: CategorySlug, limit = CATEGORY_PAGE_SIZE): Promise<CategorySticker[]> {
  const sql = getSql()
  if (!sql) return []
  try {
    const rows = (await sql`
      SELECT id, title, "thumbnailUrl", duration
      FROM stickers
      WHERE NOT "isPrivate" AND "hiddenAt" IS NULL AND category = ${category}
        AND "videoUrl" NOT LIKE '%.public.blob.vercel-storage.com/%'
        AND char_length(btrim(coalesce(title, ''))) >= ${TITLE_MIN_LENGTH}
      ORDER BY (SELECT count(*) FROM sticker_sends s WHERE s."stickerId" = stickers.id) DESC, "createdAt" DESC
      LIMIT ${limit}
    `) as { id: string; title: string | null; thumbnailUrl: string; duration: number | string }[]
    return rows.map((row) => ({ ...row, duration: Number(row.duration) }))
  } catch (error) {
    unstable_rethrow(error)
    console.error("categoryStickers failed", safeErrorMessage(error))
    return []
  }
}

export const INDEXABLE_CATEGORIES = CATEGORIES.map((category) => category.slug)
