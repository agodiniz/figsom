"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { DropdownMenu } from "radix-ui"
import { useEffect, useState } from "react"
import { FeedSpotProvider } from "@/components/feed/feed-spot"
import { FollowButton } from "@/components/profile/follow-button"
import { ArrowLeftIcon, CalendarIcon, LinkIcon, MapPinIcon, MoreIcon, ShareIcon } from "@/components/profile/icons"
import { ProfileAvatar, ProfileBanner } from "@/components/profile/profile-avatar"
import { ReportProfile } from "@/components/profile/report-profile"
import { shareProfile } from "@/components/profile/share-profile"
import { track } from "@/lib/analytics"
import { formatCount } from "@/lib/format"
import { joinedLabel, profilePath, websiteLabel, type PublicProfile } from "@/lib/profiles"

const PROFILE_SPOT = { superficie: "perfil", posicao: null } as const

const roundOverBanner =
  "grid size-10 place-items-center rounded-full bg-black/55 text-white outline-none backdrop-blur-sm transition-colors hover:bg-black/70 focus-visible:ring-4 focus-visible:ring-white/50"

const outlineButton =
  "inline-flex h-10 items-center justify-center rounded-full border border-[#111B21]/20 bg-white px-4 text-sm font-bold outline-none transition-colors hover:bg-[#111B21]/5 focus-visible:ring-4 focus-visible:ring-[#25D366]/40"

/**
 * Topo do perfil, como no X: capa com voltar e "…", foto sobre a capa, nome, @apelido (e "Segue você"), bio,
 * localização, site, quando entrou, Seguindo e Seguidores (com as listas), e as ações: no próprio, Compartilhar e
 * Editar perfil; no dos outros, Seguir e Compartilhar.
 */
export function ProfileHeader({ profile }: { profile: PublicProfile }) {
  const router = useRouter()
  const [followers, setFollowers] = useState(profile.followerCount)
  const [reporting, setReporting] = useState(false)
  const joined = joinedLabel(profile.joinedAt)

  // perfil_aberto: sem o @apelido (o $pageview já tem o endereço), só o tipo e a relação com quem vê.
  useEffect(() => {
    track("perfil_aberto", {
      perfil_tipo: "pessoa",
      eh_proprio: profile.mine,
      segue: profile.following,
      qtd_figurinhas: profile.stickerCount,
      qtd_seguidores: profile.followerCount,
    })
    // Uma vez por perfil.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.handle])

  function back() {
    if (window.history.length > 1) router.back()
    else router.push("/feed")
  }

  return (
    <div data-testid="profile-header">
      <div className="relative -mx-4 sm:mx-0">
        <ProfileBanner url={profile.bannerUrl} className="sm:rounded-3xl" />
        <button type="button" onClick={back} aria-label="Voltar" className={`absolute top-3 left-3 ${roundOverBanner}`}>
          <ArrowLeftIcon className="size-5" />
        </button>
        <DropdownMenu.Root modal={false}>
          <DropdownMenu.Trigger asChild>
            <button type="button" aria-label="Mais opções do perfil" className={`absolute top-3 right-3 ${roundOverBanner}`}>
              <MoreIcon className="size-5" />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={8}
              className="z-50 w-56 rounded-3xl bg-white p-2 text-[#111B21] shadow-[0_18px_40px_-18px_rgba(17,27,33,0.5)] ring-1 ring-[#111B21]/8"
            >
              <DropdownMenu.Item
                onSelect={() => void shareProfile(profile.handle, profile.name)}
                className="flex h-11 cursor-pointer items-center gap-2.5 rounded-2xl px-3 text-sm font-semibold outline-none data-[highlighted]:bg-[#111B21]/5"
              >
                <ShareIcon />
                Compartilhar perfil
              </DropdownMenu.Item>
              {profile.mine ? null : (
                <DropdownMenu.Item
                  onSelect={() => setReporting(true)}
                  data-testid="profile-report"
                  className="flex h-11 cursor-pointer items-center gap-2.5 rounded-2xl px-3 text-sm font-semibold text-[#B3261E] outline-none data-[highlighted]:bg-[#B3261E]/8"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 22V4" />
                    <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1" />
                  </svg>
                  Denunciar @{profile.handle}
                </DropdownMenu.Item>
              )}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>

      <div className="flex items-end justify-between gap-3">
        <div className="relative -mt-10 rounded-full bg-[#FCF5EB] p-1 sm:-mt-14">
          <ProfileAvatar handle={profile.handle} url={profile.avatarUrl} className="size-20 text-3xl sm:size-28 sm:text-4xl" />
        </div>
        {profile.mine ? null : (
          <div className="flex items-center gap-2 pt-3">
            <button
              type="button"
              aria-label="Compartilhar perfil"
              onClick={() => void shareProfile(profile.handle, profile.name)}
              className="grid size-10 place-items-center rounded-full border border-[#111B21]/20 bg-white outline-none hover:bg-[#111B21]/5 focus-visible:ring-4 focus-visible:ring-[#25D366]/40"
            >
              <ShareIcon />
            </button>
            <FeedSpotProvider value={PROFILE_SPOT}>
              <FollowButton handle={profile.handle} initial={profile.following} onCount={setFollowers} />
            </FeedSpotProvider>
          </div>
        )}
      </div>

      <div className="mt-3">
        <h1 className="text-2xl leading-tight font-extrabold tracking-tight break-words">{profile.name}</h1>
        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[#111B21]/60">
          @{profile.handle}
          {profile.followsYou ? (
            <span className="rounded-md bg-[#111B21]/8 px-1.5 py-0.5 text-xs font-semibold text-[#111B21]/70">Segue você</span>
          ) : null}
        </p>
        {profile.bio ? <p className="mt-3 whitespace-pre-line break-words" data-testid="profile-bio">{profile.bio}</p> : null}

        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[15px] text-[#111B21]/60">
          {profile.location ? (
            <li className="inline-flex items-center gap-1">
              <MapPinIcon />
              {profile.location}
            </li>
          ) : null}
          {profile.website ? (
            <li className="inline-flex min-w-0 items-center gap-1">
              <LinkIcon />
              <a
                href={profile.website}
                target="_blank"
                rel="nofollow ugc noopener noreferrer"
                className="truncate text-[#008069] hover:underline"
                data-testid="profile-website"
              >
                {websiteLabel(profile.website)}
              </a>
            </li>
          ) : null}
          {joined ? (
            <li className="inline-flex items-center gap-1">
              <CalendarIcon />
              {joined}
            </li>
          ) : null}
        </ul>

        <p className="mt-3 flex gap-5 text-[15px]">
          <Link href={`${profilePath(profile.handle)}/seguindo`} className="hover:underline" data-testid="following-link">
            <strong className="tabular-nums">{formatCount(profile.followingCount)}</strong>{" "}
            <span className="text-[#111B21]/60">Seguindo</span>
          </Link>
          <Link href={`${profilePath(profile.handle)}/seguidores`} className="hover:underline" data-testid="follower-count">
            <strong className="tabular-nums">{formatCount(followers)}</strong>{" "}
            <span className="text-[#111B21]/60">{followers === 1 ? "Seguidor" : "Seguidores"}</span>
          </Link>
        </p>

        {profile.mine ? (
          <div className="mt-4 grid grid-cols-2 gap-3">
            <button type="button" onClick={() => void shareProfile(profile.handle, profile.name)} className={outlineButton}>
              Compartilhar perfil
            </button>
            <Link href="/perfil/editar" className={outlineButton} data-testid="edit-profile">
              Editar perfil
            </Link>
          </div>
        ) : null}
      </div>

      {profile.mine ? null : <ReportProfile handle={profile.handle} open={reporting} onOpenChange={setReporting} />}
    </div>
  )
}
