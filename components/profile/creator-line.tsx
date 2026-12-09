"use client"

import Link from "next/link"
import { FollowButton } from "@/components/profile/follow-button"
import { ProfileAvatar } from "@/components/profile/profile-avatar"
import { profilePath, type StickerCreator } from "@/lib/profiles"

/** Quem fez a figurinha (só quem ativou o perfil): foto, nome e @apelido com o link do perfil, e Seguir. */
export function CreatorLine({ creator, stickerId }: { creator: StickerCreator; stickerId: string }) {
  return (
    <div className="mb-2 flex min-w-0 items-center gap-2.5" data-testid="sticker-creator">
      <Link
        href={profilePath(creator.handle)}
        className="flex min-w-0 items-center gap-2 rounded-full outline-none focus-visible:ring-4 focus-visible:ring-white/40"
      >
        <ProfileAvatar handle={creator.handle} url={creator.avatarUrl} className="size-9 text-sm ring-1 ring-white/30" />
        <span className="grid min-w-0 leading-tight [text-shadow:0_1px_3px_rgb(0_0_0/0.5)]">
          <span className="truncate text-sm font-bold">{creator.name}</span>
          <span className="truncate text-xs text-white/75">@{creator.handle}</span>
        </span>
      </Link>
      {creator.mine ? null : (
        <FollowButton handle={creator.handle} initial={creator.following} tone="dark" back={`/feed/${stickerId}`} />
      )}
    </div>
  )
}
