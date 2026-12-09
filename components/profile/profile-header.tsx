"use client"

import Link from "next/link"
import { useState } from "react"
import { FeedSpotProvider } from "@/components/feed/feed-spot"
import { FollowButton } from "@/components/profile/follow-button"
import { formatCount } from "@/lib/format"
import type { PublicProfile } from "@/lib/profiles"

const PROFILE_SPOT = { superficie: "perfil", posicao: null } as const

/** Topo do perfil público: inicial, nome, @apelido, contagens e Seguir (ou "Editar perfil" no próprio). */
export function ProfileHeader({ profile }: { profile: PublicProfile }) {
  const [followers, setFollowers] = useState(profile.followerCount)

  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-center" data-testid="profile-header">
      <span
        aria-hidden="true"
        className="grid size-20 shrink-0 place-items-center rounded-full bg-[#103928] text-3xl font-bold text-white uppercase"
      >
        {profile.handle[0]}
      </span>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-3xl font-bold tracking-tight">{profile.name}</h1>
        <p className="truncate text-[#111B21]/65">@{profile.handle}</p>
        <dl className="mt-3 flex gap-5 text-sm">
          <Count label={profile.stickerCount === 1 ? "figurinha" : "figurinhas"} value={profile.stickerCount} />
          <Count label={followers === 1 ? "seguidor" : "seguidores"} value={followers} testId="follower-count" />
          <Count label="seguindo" value={profile.followingCount} />
        </dl>
      </div>
      {profile.mine ? (
        <Link
          href="/perfil"
          className="inline-flex h-11 items-center justify-center rounded-full border border-[#111B21]/20 bg-white px-5 text-sm font-semibold outline-none hover:bg-[#111B21]/5 focus-visible:ring-4 focus-visible:ring-[#25D366]/40"
        >
          Editar perfil
        </Link>
      ) : (
        <FeedSpotProvider value={PROFILE_SPOT}>
          <FollowButton handle={profile.handle} initial={profile.following} onCount={setFollowers} />
        </FeedSpotProvider>
      )}
    </div>
  )
}

function Count({ label, value, testId }: { label: string; value: number; testId?: string }) {
  return (
    <div className="flex items-baseline gap-1" data-testid={testId}>
      <dt className="sr-only">{label}</dt>
      <dd className="font-bold tabular-nums">{formatCount(value)}</dd>
      <span aria-hidden="true" className="text-[#111B21]/65">
        {label}
      </span>
    </div>
  )
}
