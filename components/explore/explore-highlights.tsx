import Link from "next/link"
import { categoryLabel } from "@/lib/categories"
import { thumbSrc } from "@/lib/media-url"
import { categoryTag, tagPath } from "@/lib/tags"
import type { Sticker } from "@/lib/types"

/**
 * Topo do Explorar sem busca: a fileira "Em alta agora" (as que mais renderam nos últimos dias, lib/stickers.ts
 * listTrendingStickers) e os atalhos de categoria, primeiro as que a conta mais curte (lib/ranking.ts exploreCategories).
 * Tocar numa figurinha abre a página dela; numa categoria, a tag dela.
 */
export function ExploreHighlights({ trending, categories }: { trending: Sticker[]; categories: string[] }) {
  if (trending.length === 0 && categories.length === 0) return null
  return (
    <div className="mb-3 space-y-3" data-testid="explore-highlights">
      {trending.length > 0 ? (
        <section aria-labelledby="em-alta">
          <h2 id="em-alta" className="px-3 text-sm font-bold sm:px-1">
            Em alta agora
          </h2>
          <ol className="mt-2 flex snap-x gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:px-1 [&::-webkit-scrollbar]:hidden">
            {trending.map((sticker, index) => {
              const title = sticker.title?.trim() || "Figurinha"
              return (
                <li key={sticker.id} className="w-24 shrink-0 snap-start">
                  <Link
                    href={`/feed/${sticker.id}`}
                    className="group block"
                    aria-label={`${index + 1}º em alta: ${title}`}
                    data-testid="trending-item"
                  >
                    <span className="relative block aspect-square overflow-hidden rounded-2xl bg-[#111B21]/5">
                      {/* eslint-disable-next-line @next/next/no-img-element -- mesma capa otimizada do mosaico */}
                      <img
                        src={thumbSrc(sticker.thumbnailUrl, 256)}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        draggable={false}
                        className="absolute inset-0 size-full object-cover transition-transform group-active:scale-95"
                      />
                      <span className="absolute top-1 left-1 grid min-w-6 place-items-center rounded-full bg-black/60 px-1.5 text-xs font-bold text-white">
                        {index + 1}
                      </span>
                    </span>
                    <span className="mt-1 block truncate text-xs text-[#111B21]/80">{title}</span>
                  </Link>
                </li>
              )
            })}
          </ol>
        </section>
      ) : null}
      {categories.length > 0 ? (
        <nav aria-label="Categorias" className="flex gap-2 overflow-x-auto px-3 [scrollbar-width:none] sm:px-1 [&::-webkit-scrollbar]:hidden">
          {categories.map((slug) => (
            <Link
              key={slug}
              href={tagPath(categoryTag(slug))}
              className="shrink-0 rounded-full border border-[#111B21]/15 bg-white px-3 py-1.5 text-sm font-semibold whitespace-nowrap active:bg-[#111B21]/5"
            >
              {categoryLabel(slug) ?? slug}
            </Link>
          ))}
        </nav>
      ) : null}
    </div>
  )
}
