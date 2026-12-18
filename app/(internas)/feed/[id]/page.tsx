import type { Metadata } from "next"
import { Suspense } from "react"
import { notFound } from "next/navigation"
import { FeedOpened } from "@/components/feed/feed-opened"
import { FeedWatchPage } from "@/components/feed/feed-watch-page"
import { ResumeSendSheet } from "@/components/share/resume-send"
import { getPublicSticker, listStickers } from "@/lib/stickers"
import { readFeedViewer } from "@/lib/seen-stickers-server"
import { jsonLdScript, stickerDescription, stickerJsonLd, stickerName } from "@/lib/seo"
import { SITE_URL } from "@/lib/site-url"

// Rota dinâmica: o cabeçalho lê o caminho, então ela renderiza na hora do pedido (como /pacotes/[id]).
export const instant = false

/** Ids de figurinha: UUID hoje; aceita o formato antigo sem deixar passar lixo. */
const STICKER_ID = /^[A-Za-z0-9-]{8,64}$/

export async function generateMetadata({ params }: PageProps<"/feed/[id]">): Promise<Metadata> {
  const { id } = await params
  const sticker = STICKER_ID.test(id) ? await getPublicSticker(id) : null
  // Sem a figurinha pública: não existe ou é privada (a dona vê a página, mas a prévia do link não mostra nada).
  if (!sticker) return { title: "Figurinha com áudio · Figurinhas com áudio", robots: { index: false } }
  const title = stickerName(sticker)
  const description = stickerDescription(sticker)
  return {
    title: `${title} · Figurinha com áudio para WhatsApp`,
    description,
    alternates: { canonical: `/feed/${sticker.id}` },
    // A capa quadrada aparece na prévia do link no WhatsApp.
    openGraph: { title, description, images: [{ url: sticker.thumbnailUrl, width: 512, height: 512, alt: title }] },
    twitter: { card: "summary", title, description, images: [sticker.thumbnailUrl] },
  }
}

/**
 * Endereço próprio de cada figurinha: abre o modo Assistir nela e segue para o resto do feed. É o link que o
 * "Enviar link" compartilha.
 */
export default function FeedStickerPage({ params }: PageProps<"/feed/[id]">) {
  return (
    <>
      <FeedOpened surface="pagina_figurinha" />
      <Suspense fallback={<div className="fixed inset-0 z-[70] bg-black" aria-busy="true" />}>
        <StickerWatch params={params} />
      </Suspense>
    </>
  )
}

async function StickerWatch({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!STICKER_ID.test(id)) notFound()
  const viewer = await readFeedViewer()
  const [sticker, page] = await Promise.all([
    getPublicSticker(id, viewer.userId),
    listStickers({ search: null, category: null, ...viewer }),
  ])
  if (!sticker) notFound()
  const rest = page.stickers.filter((item) => item.id !== sticker.id)
  return (
    <>
      {/* Dados estruturados de vídeo (schema.org VideoObject) para os resultados de vídeo do Google. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(stickerJsonLd(sticker, `${SITE_URL}/feed/${sticker.id}`)) }}
      />
      <FeedWatchPage stickers={[sticker, ...rest]} nextCursor={page.nextCursor} />
      {/* Quem tocou em receber sem conta volta do login para cá: o envio continua sozinho. */}
      <ResumeSendSheet stickerId={sticker.id} title={sticker.title ?? ""} />
    </>
  )
}
