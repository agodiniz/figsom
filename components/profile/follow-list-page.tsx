import Link from "next/link"
import { notFound } from "next/navigation"
import { FollowList } from "@/components/profile/follow-list"
import { getCurrentUser } from "@/lib/auth"
import { normalizeHandle, profilePath } from "@/lib/profiles"
import { getPublicProfile, listFollows } from "@/lib/profiles-db"
import { safeErrorMessage } from "@/lib/sanitize"

/** Seguidores ou Seguindo de um perfil, com as duas abas no topo como no X. */
export async function FollowListPage({ params, which }: { params: Promise<{ apelido: string }>; which: "seguidores" | "seguindo" }) {
  const handle = normalizeHandle(decodeURIComponent((await params).apelido))
  if (!handle) notFound()
  const viewer = (await getCurrentUser())?.id ?? null
  const profile = await getPublicProfile(handle, viewer).catch((error) => {
    console.error("follow list page failed", safeErrorMessage(error))
    return null
  })
  if (!profile) notFound()
  const page = await listFollows(profile.userId, which === "seguidores" ? "followers" : "following", viewer, null)
  const base = profilePath(profile.handle)
  const tab = (key: "seguidores" | "seguindo", label: string) => (
    <Link
      href={`${base}/${key}`}
      replace
      aria-current={which === key ? "page" : undefined}
      className={`relative flex h-12 flex-1 items-center justify-center text-[15px] font-semibold hover:bg-[#111B21]/5 ${
        which === key ? "text-[#111B21]" : "text-[#111B21]/55"
      }`}
    >
      {label}
      {which === key ? <span aria-hidden="true" className="absolute bottom-0 h-1 w-14 rounded-full bg-[#25D366]" /> : null}
    </Link>
  )
  return (
    <div className="mx-auto max-w-2xl pb-6">
      <div className="flex items-center gap-4 py-2">
        <Link
          href={base}
          aria-label={`Voltar para o perfil de @${profile.handle}`}
          className="grid size-10 place-items-center rounded-full hover:bg-[#111B21]/5"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m12 19-7-7 7-7" />
            <path d="M19 12H5" />
          </svg>
        </Link>
        <div className="min-w-0">
          <h1 className="truncate text-xl leading-tight font-extrabold">{profile.name}</h1>
          <p className="truncate text-sm text-[#111B21]/60">@{profile.handle}</p>
        </div>
      </div>
      <nav aria-label="Seguidores e seguindo" className="-mx-4 flex border-b border-[#111B21]/10 sm:mx-0">
        {tab("seguidores", "Seguidores")}
        {tab("seguindo", "Seguindo")}
      </nav>
      <FollowList key={which} handle={profile.handle} which={which} people={page.people} nextCursor={page.nextCursor} />
    </div>
  )
}
