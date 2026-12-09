import type { Metadata } from "next"
import { Suspense } from "react"
import Link from "next/link"
import { notFound } from "next/navigation"
import { CreatorStickers } from "@/components/profile/creator-stickers"
import { ProfileHeader } from "@/components/profile/profile-header"
import { getCurrentUser } from "@/lib/auth"
import { normalizeHandle } from "@/lib/profiles"
import { getPublicProfile } from "@/lib/profiles-db"
import { safeErrorMessage } from "@/lib/sanitize"
import { listCreatorStickers } from "@/lib/stickers"

// Página dinâmica: o botão Seguir depende de quem vê. Renderiza na hora do pedido.
export const instant = false

/** O perfil é público por escolha da pessoa, mas não entra no Google: dá para desativar e sumir de verdade. */
export async function generateMetadata({ params }: PageProps<"/perfil/[apelido]">): Promise<Metadata> {
  const handle = normalizeHandle(decodeURIComponent((await params).apelido))
  return {
    title: handle ? `@${handle} · Figurinhas com áudio` : "Perfil · Figurinhas com áudio",
    robots: { index: false, follow: true },
  }
}

/** Perfil público (sql/034_profiles_follows.sql): quem é, quantos seguem, Seguir e as figurinhas públicas. */
export default function PerfilPage({ params }: PageProps<"/perfil/[apelido]">) {
  return (
    <div className="py-6">
      <Suspense fallback={<div className="h-28 animate-pulse rounded-[2rem] bg-[#111B21]/8" />}>
        <Profile params={params} />
      </Suspense>
    </div>
  )
}

async function Profile({ params }: { params: Promise<{ apelido: string }> }) {
  const handle = normalizeHandle(decodeURIComponent((await params).apelido))
  if (!handle) notFound()
  const viewer = (await getCurrentUser())?.id ?? null
  const profile = await getPublicProfile(handle, viewer).catch((error) => {
    console.error("profile page failed", safeErrorMessage(error))
    return null
  })
  if (!profile) notFound()
  const page = await listCreatorStickers({ ownerId: profile.userId }, viewer, null)
  // O id da conta não vai para o navegador.
  const shown = {
    handle: profile.handle,
    name: profile.name,
    followerCount: profile.followerCount,
    followingCount: profile.followingCount,
    stickerCount: profile.stickerCount,
    following: profile.following,
    mine: profile.mine,
  }

  return (
    <>
      <ProfileHeader profile={shown} />
      <div className="mt-8">
        {page.stickers.length > 0 ? (
          <CreatorStickers
            key={profile.handle}
            stickers={page.stickers}
            nextCursor={page.nextCursor}
            handle={profile.handle}
            surface="perfil"
            testId="profile-grid"
          />
        ) : (
          <div className="grid justify-items-center gap-2 rounded-[2rem] bg-white p-8 text-center ring-1 ring-[#111B21]/8">
            <p className="text-lg font-semibold">Nenhuma figurinha pública ainda.</p>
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
        )}
      </div>
    </>
  )
}
