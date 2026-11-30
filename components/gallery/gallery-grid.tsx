import { StickerCard } from "@/components/gallery/sticker-card"
import type { Sticker } from "@/lib/types"

export function GalleryGrid({ stickers }: { stickers: Sticker[] }) {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4">
      {stickers.map((sticker) => (
        <li key={sticker.id}>
          <StickerCard sticker={sticker} />
        </li>
      ))}
    </ul>
  )
}
