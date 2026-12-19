import Link from "next/link"
import { notFound } from "next/navigation"
import { cacheLife } from "next/cache"
import { CategoryLinks } from "@/components/seo/category-links"
import type { CategorySlug } from "@/lib/categories"
import { thumbSrc } from "@/lib/media-url"
import { CATEGORY_COPY, CATEGORY_PAGE_SIZE, categoryPagePath, categoryStickers, stickerName } from "@/lib/seo"

/** As figurinhas da categoria, guardadas por uma hora: o Google recebe a grade pronta no HTML. */
async function cachedStickers(categoria: CategorySlug, pagina: number) {
  "use cache"
  cacheLife("hours")
  return categoryStickers(categoria, pagina)
}

/**
 * Página de categoria para a busca do Google ("figurinha de bom dia com áudio" etc.): título, texto e uma grade de
 * links para a página de cada figurinha, que o Google segue.
 */
export async function CategoryPageContent({ categoria, pagina }: { categoria: CategorySlug; pagina: number }) {
  const copy = CATEGORY_COPY[categoria]
  const { stickers, total } = await cachedStickers(categoria, pagina)
  if (pagina > 1 && stickers.length === 0) notFound()
  const pages = Math.ceil(total / CATEGORY_PAGE_SIZE)

  return (
    <div className="py-6">
      <nav aria-label="Caminho" className="text-sm text-[#111B21]/60">
        <Link href="/figurinhas-com-audio" className="hover:underline">
          Figurinhas com áudio
        </Link>
      </nav>
      <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">{copy.heading}</h1>
      <p className="mt-2 max-w-2xl text-[#111B21]/75">{copy.intro}</p>
      {categoria === "natal-acervo" ? (
        <p className="mt-2 max-w-2xl text-[#111B21]/75">
          Quer juntar várias num presente?{" "}
          <Link href="/natal" className="font-semibold text-[#008069] underline-offset-4 hover:underline">
            Crie um cartão de Natal com áudio
          </Link>{" "}
          e mande por link.
        </p>
      ) : null}
      <div className="mt-5">
        <CategoryLinks current={categoria} />
      </div>

      {stickers.length === 0 ? (
        <p className="mt-8 text-[#111B21]/75">Ainda não tem figurinha neste tema. Que tal criar a primeira?</p>
      ) : (
        <ul className="mt-6 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6" data-testid="category-grid">
          {stickers.map((sticker) => {
            const name = stickerName(sticker)
            return (
              <li key={sticker.id}>
                <Link href={`/feed/${sticker.id}`} className="group block outline-none">
                  <span className="relative block aspect-square overflow-hidden rounded-2xl bg-[#111B21]/10 group-focus-visible:ring-4 group-focus-visible:ring-[#25D366]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={thumbSrc(sticker.thumbnailUrl, 384)}
                      alt={`Figurinha com áudio: ${name}`}
                      loading="lazy"
                      decoding="async"
                      className="size-full object-cover transition-transform group-hover:scale-105"
                    />
                  </span>
                  <span className="mt-1 line-clamp-2 block text-sm font-medium text-[#111B21]">{name}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}

      {pages > 1 ? (
        <nav aria-label="Páginas" className="mt-8 flex flex-wrap gap-2">
          {Array.from({ length: pages }, (_, index) => index + 1).map((number) => (
            <Link
              key={number}
              href={categoryPagePath(categoria, number)}
              aria-current={number === pagina ? "page" : undefined}
              className={`inline-grid h-10 min-w-10 place-items-center rounded-full border px-3 text-sm font-medium ${
                number === pagina
                  ? "border-[#25D366]/50 bg-[#E6FFDA] text-[#103928]"
                  : "border-[#111B21]/15 bg-white text-[#111B21] hover:border-[#008069]/50"
              }`}
            >
              {number}
            </Link>
          ))}
        </nav>
      ) : null}

      <section className="mt-10 max-w-2xl" aria-labelledby="como-usar">
        <h2 id="como-usar" className="text-xl font-bold tracking-tight">
          Como mandar figurinha com áudio no WhatsApp
        </h2>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-[#111B21]/80">
          <li>Toque na figurinha para ouvir o som.</li>
          <li>Toque em receber no WhatsApp: ela chega no seu número, pronta para salvar.</li>
          <li>Salve nas suas figurinhas e mande em qualquer conversa ou grupo.</li>
        </ol>
        <p className="mt-4 text-[#111B21]/75">
          Quer uma do seu jeito?{" "}
          <Link href="/criar" className="font-semibold text-[#008069] underline-offset-4 hover:underline">
            Crie uma figurinha com áudio
          </Link>{" "}
          com um vídeo do celular ou um link do TikTok ou do Instagram.
        </p>
      </section>
    </div>
  )
}
