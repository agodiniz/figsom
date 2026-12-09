"use client"

import { StickerWall, TileStats } from "@/components/feed/sticker-wall"
import type { Sticker } from "@/lib/types"

/** Aba "Populares" do perfil: as mais mandadas, sem paginar (lib/stickers.ts, listPopularCreatorStickers). */
export function PopularWall({ stickers }: { stickers: Sticker[] }) {
  return (
    <StickerWall
      stickers={stickers}
      surface="perfil"
      testId="profile-popular-grid"
      tileOverlay={(sticker) => <TileStats sticker={sticker} />}
    />
  )
}
