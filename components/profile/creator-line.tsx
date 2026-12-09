"use client"

import Link from "next/link"
import { Logo } from "@/components/brand/logo"
import { FollowButton } from "@/components/profile/follow-button"
import { ProfileAvatar } from "@/components/profile/profile-avatar"
import { profilePath, type StickerCreator } from "@/lib/profiles"

/**
 * Quem fez a figurinha (só quem ativou o perfil): foto, nome e @apelido com o link do perfil, e Seguir. As do
 * coletor mostram o perfil da casa: a logo e figurinhascomaudio.app, sem Seguir (não é uma conta).
 * `tone`: claro sobre o vídeo (modo Assistir) ou escuro sobre o fundo do site (cartões do feed).
 */
export function CreatorLine({
  creator,
  stickerId,
  tone = "dark",
  className = "mb-2",
}: {
  creator: StickerCreator
  stickerId: string
  tone?: "dark" | "light"
  className?: string
}) {
  const onVideo = tone === "dark"
  return (
    <div className={`flex min-w-0 items-center gap-2.5 ${className}`} data-testid="sticker-creator">
      <Link
        href={profilePath(creator.handle)}
        className={`flex min-w-0 items-center gap-2 rounded-full outline-none focus-visible:ring-4 ${onVideo ? "focus-visible:ring-white/40" : "focus-visible:ring-[#25D366]/40"}`}
      >
        {creator.house ? (
          <span className={`grid size-9 shrink-0 place-items-center rounded-full bg-white ${onVideo ? "ring-1 ring-white/30" : "ring-1 ring-[#111B21]/10"}`}>
            <Logo className="size-7" />
          </span>
        ) : (
          <ProfileAvatar
            handle={creator.handle}
            url={creator.avatarUrl}
            className={`size-9 text-sm ${onVideo ? "ring-1 ring-white/30" : "ring-1 ring-[#111B21]/10"}`}
          />
        )}
        <span className={`grid min-w-0 leading-tight ${onVideo ? "[text-shadow:0_1px_3px_rgb(0_0_0/0.5)]" : ""}`}>
          <span className="flex min-w-0 items-center gap-1 truncate text-sm font-bold">
            <span className="truncate">{creator.name}</span>
            {creator.house ? <OfficialBadge /> : null}
          </span>
          <span className={`truncate text-xs ${onVideo ? "text-white/75" : "text-[#111B21]/55"}`}>
            {creator.house ? "Perfil oficial" : `@${creator.handle}`}
          </span>
        </span>
      </Link>
      {creator.mine || creator.house ? null : (
        <FollowButton
          handle={creator.handle}
          initial={creator.following}
          tone={onVideo ? "dark" : "light"}
          back={`/feed/${stickerId}`}
        />
      )}
    </div>
  )
}

/** Selo verde do perfil oficial, como o de verificado. */
function OfficialBadge() {
  return (
    <svg viewBox="0 0 24 24" aria-label="Oficial" role="img" className="size-4 shrink-0 text-[#25D366]">
      <path
        fill="currentColor"
        d="M12 1.5 14.6 4l3.6-.4.9 3.5 3.2 1.8-1.5 3.3 1.5 3.3-3.2 1.8-.9 3.5-3.6-.4L12 22.5 9.4 20l-3.6.4-.9-3.5-3.2-1.8 1.5-3.3-1.5-3.3 3.2-1.8.9-3.5 3.6.4z"
      />
      <path d="m8 12.2 2.7 2.6L16.2 9" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
