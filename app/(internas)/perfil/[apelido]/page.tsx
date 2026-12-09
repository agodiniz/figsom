import type { Metadata } from "next"
import { Suspense } from "react"
import Link from "next/link"
import { notFound } from "next/navigation"
import { CreatorStickers } from "@/components/profile/creator-stickers"
import { HouseProfileHeader } from "@/components/profile/house-profile-header"
import { PopularWall } from "@/components/profile/popular-wall"
import { ProfileHeader } from "@/components/profile/profile-header"
import { ProfileTabs } from "@/components/profile/profile-tabs"
import { getCurrentUser } from "@/lib/auth"
import { houseProfile } from "@/lib/explore-db"
import { HOUSE_HANDLE, normalizeHandle, type PublicProfile } from "@/lib/profiles"
import { getPublicProfile } from "@/lib/profiles-db"
import { safeErrorMessage } from "@/lib/sanitize"
import { listCreatorStickers, listPopularCreatorStickers } from "@/lib/stickers"

// Página dinâmica: o botão Seguir depende de quem vê. Renderiza na hora do pedido.
export const instant = false

/** O perfil é público por escolha da pessoa, mas não entra no Google: dá para desativar e sumir de verdade. */
export async function generateMetadata({ params }: PageProps<"/perfil/[apelido]">): Promise<Metadata> {
  const raw = decodeURIComponent((await params).apelido)
  if (raw.toLowerCase() === HOUSE_HANDLE) return { title: `${HOUSE_HANDLE} · Figurinhas com áudio` }
  const handle = normalizeHandle(raw)
  return {
    title: handle ? `@${handle} · Figurinhas com áudio` : "Perfil · Figurinhas com áudio",
    robots: { index: false, follow: true },
  }
}

/** Perfil público no modelo do X (sql/034 e sql/035): capa, foto, bio, contagens, Seguir e as figurinhas. */
export default function PerfilPage({ params, searchParams }: PageProps<"/perfil/[apelido]">) {
  return (
    <div className="pt-2 pb-6">
      <Suspense fallback={<div className="-mx-4 aspect-[3/1] animate-pulse bg-[#111B21]/8 sm:mx-0 sm:rounded-3xl" />}>
        <Profile params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function Profile({
  params,
  searchParams,
}: {
  params: Promise<{ apelido: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const raw = decodeURIComponent((await params).apelido)
  if (raw.toLowerCase() === HOUSE_HANDLE) return <HouseProfile />
  const handle = normalizeHandle(raw)
  if (!handle) notFound()
  const tab = (await searchParams).aba === "populares" ? "populares" : "figurinhas"
  const viewer = (await getCurrentUser())?.id ?? null
  const profile = await getPublicProfile(handle, viewer).catch((error) => {
    console.error("profile page failed", safeErrorMessage(error))
    return null
  })
  if (!profile) notFound()
  const page =
    tab === "populares"
      ? await listPopularCreatorStickers(profile.userId, viewer)
      : await listCreatorStickers({ ownerId: profile.userId }, viewer, null)
  // O id da conta não vai para o navegador.
  const shown: PublicProfile = {
    handle: profile.handle,
    name: profile.name,
    bio: profile.bio,
    location: profile.location,
    website: profile.website,
    avatarUrl: profile.avatarUrl,
    bannerUrl: profile.bannerUrl,
    joinedAt: profile.joinedAt,
    followerCount: profile.followerCount,
    followingCount: profile.followingCount,
    stickerCount: profile.stickerCount,
    following: profile.following,
    followsYou: profile.followsYou,
    mine: profile.mine,
  }

  return (
    <>
      <ProfileHeader profile={shown} />
      <ProfileTabs handle={profile.handle} active={tab} count={profile.stickerCount} />
      <div className="mt-1">
        {page.stickers.length === 0 ? (
          <div className="mt-6 grid justify-items-center gap-2 px-4 py-8 text-center">
            <p className="text-xl font-extrabold">
              {profile.mine ? "Você ainda não publicou figurinhas." : `@${profile.handle} ainda não publicou figurinhas.`}
            </p>
            {profile.mine ? (
              <>
                <p className="max-w-sm text-sm text-[#111B21]/65">
                  As figurinhas que você publicar como públicas aparecem aqui para quem te segue.
                </p>
                <Link
                  href="/criar"
                  className="mt-3 inline-flex h-11 items-center rounded-full bg-[#25D366] px-5 text-sm font-semibold text-[#111B21] hover:bg-[#1ebe5d]"
                >
                  Criar figurinha
                </Link>
              </>
            ) : (
              <p className="max-w-sm text-sm text-[#111B21]/65">Siga para ver as próximas no feed, na aba Seguindo.</p>
            )}
          </div>
        ) : tab === "populares" ? (
          <PopularWall stickers={page.stickers} />
        ) : (
          <CreatorStickers
            key={profile.handle}
            stickers={page.stickers}
            nextCursor={page.nextCursor}
            handle={profile.handle}
            surface="perfil"
            testId="profile-grid"
          />
        )}
      </div>
    </>
  )
}

/** O perfil da casa: as figurinhas publicadas pelo coletor, das mais novas. */
async function HouseProfile() {
  const viewer = (await getCurrentUser())?.id ?? null
  const [profile, page] = await Promise.all([houseProfile(), listCreatorStickers({ house: true }, viewer, null)])
  return (
    <>
      <HouseProfileHeader bio={profile.bio} stickerCount={profile.stickerCount} />
      <div className="mt-5">
        <CreatorStickers stickers={page.stickers} nextCursor={page.nextCursor} house surface="perfil" testId="profile-grid" />
      </div>
    </>
  )
}
