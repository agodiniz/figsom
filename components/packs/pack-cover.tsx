import { AnimatedIcon } from "@/components/icons/animated-icon"
import { BookmarkIcon } from "@/components/icons/bookmark"
import { mediaPath } from "@/lib/media-url"

/** Capa do pacote: mosaico 2×2 com as últimas figurinhas, ou um ícone quando está vazio. */
export function PackCover({ covers }: { covers: string[] }) {
  if (covers.length === 0) {
    return (
      <div className="grid aspect-square place-items-center bg-[#E6FFDA] text-[#008069]">
        <AnimatedIcon icon={BookmarkIcon} size={40} />
      </div>
    )
  }
  const tiles = covers.slice(0, 4)
  return (
    <div className={`grid aspect-square gap-0.5 bg-[#111B21] ${tiles.length > 1 ? "grid-cols-2" : ""}`}>
      {tiles.map((url, index) => (
        // Capas já servidas pela galeria; não vale passar pelo otimizador de imagens.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={`${url}-${index}`}
          src={mediaPath(url)}
          alt=""
          loading="lazy"
          className={`h-full w-full object-cover ${tiles.length === 3 && index === 0 ? "row-span-2" : ""}`}
        />
      ))}
    </div>
  )
}
