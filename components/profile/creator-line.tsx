"use client"

import Link from "next/link"
import { FollowButton } from "@/components/profile/follow-button"
import { profilePath, type StickerCreator } from "@/lib/profiles"

/** Quem fez a figurinha (só quem ativou o perfil), com o link do perfil e Seguir. No modo Assistir, sobre o escuro. */
export function CreatorLine({ creator, stickerId }: { creator: StickerCreator; stickerId: string }) {
  return (
    <div className="mb-2 flex min-w-0 items-center gap-2.5" data-testid="sticker-creator">
      <Link
        href={profilePath(creator.handle)}
        className="flex min-w-0 items-center gap-2 rounded-full outline-none focus-visible:ring-4 focus-visible:ring-white/40"
      >
        <span
          aria-hidden="true"
          className="grid size-8 shrink-0 place-items-center rounded-full bg-[#103928] text-sm font-bold text-white uppercase ring-1 ring-white/30"
        >
          {creator.handle[0]}
        </span>
        <span className="min-w-0 truncate text-sm font-semibold [text-shadow:0_1px_3px_rgb(0_0_0/0.5)]">
          @{creator.handle}
        </span>
      </Link>
      {creator.mine ? null : (
        <FollowButton handle={creator.handle} initial={creator.following} tone="dark" back={`/feed/${stickerId}`} />
      )}
    </div>
  )
}
