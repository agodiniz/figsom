"use client"

import Link from "next/link"
import { useState } from "react"
import { FeedSpotProvider } from "@/components/feed/feed-spot"
import { FollowButton } from "@/components/profile/follow-button"
import { ProfileAvatar } from "@/components/profile/profile-avatar"
import { profilePath, type ProfileListItem } from "@/lib/profiles"

const LIST_SPOT = { superficie: "perfil", posicao: null } as const

/** Lista de seguidores ou de quem o perfil segue, como no X: foto, nome, @apelido, "Segue você", bio e Seguir. */
export function FollowList({
  handle,
  which,
  people: initial,
  nextCursor,
}: {
  handle: string
  which: "seguidores" | "seguindo"
  people: ProfileListItem[]
  nextCursor: string | null
}) {
  const [people, setPeople] = useState(initial)
  const [cursor, setCursor] = useState(nextCursor)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)

  async function more() {
    if (!cursor || loading) return
    setLoading(true)
    setFailed(false)
    try {
      const params = new URLSearchParams({ lista: which, cursor })
      const response = await fetch(`/api/perfis/${encodeURIComponent(handle)}/pessoas?${params.toString()}`)
      if (!response.ok) throw new Error(String(response.status))
      const page = (await response.json()) as { people: ProfileListItem[]; nextCursor: string | null }
      setPeople((current) => [...current, ...page.people.filter((person) => !current.some((p) => p.handle === person.handle))])
      setCursor(page.nextCursor)
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }

  if (people.length === 0) {
    return (
      <div className="px-4 py-12 text-center">
        <p className="text-xl font-extrabold">{which === "seguidores" ? "Ninguém segue ainda." : "Não segue ninguém ainda."}</p>
        <p className="mx-auto mt-2 max-w-sm text-sm text-[#111B21]/65">
          {which === "seguidores"
            ? `Quando alguém seguir @${handle}, aparece aqui.`
            : `Quando @${handle} seguir alguém, aparece aqui.`}
        </p>
      </div>
    )
  }

  return (
    <FeedSpotProvider value={LIST_SPOT}>
      <ul className="-mx-4 divide-y divide-[#111B21]/8 sm:mx-0" data-testid="follow-list">
        {people.map((person) => (
          <li key={person.handle} className="relative flex gap-3 px-4 py-3 hover:bg-[#111B21]/[0.03]">
            <ProfileAvatar handle={person.handle} url={person.avatarUrl} className="size-11 text-lg" />
            <div className="min-w-0 flex-1">
              <div className="flex items-start gap-3">
                <Link href={profilePath(person.handle)} className="min-w-0 flex-1 outline-none after:absolute after:inset-0 focus-visible:underline">
                  <span className="block truncate font-bold">{person.name}</span>
                  <span className="flex items-center gap-2 text-sm text-[#111B21]/60">
                    <span className="truncate">@{person.handle}</span>
                    {person.followsYou ? (
                      <span className="shrink-0 rounded-md bg-[#111B21]/8 px-1.5 py-0.5 text-xs font-semibold">Segue você</span>
                    ) : null}
                  </span>
                </Link>
                {person.mine ? null : (
                  <div className="relative z-10">
                    <FollowButton handle={person.handle} initial={person.following} />
                  </div>
                )}
              </div>
              {person.bio ? <p className="mt-1 line-clamp-3 text-[15px] whitespace-pre-line break-words">{person.bio}</p> : null}
            </div>
          </li>
        ))}
      </ul>
      {cursor ? (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={() => void more()}
            disabled={loading}
            className="h-11 rounded-full border border-[#111B21]/15 bg-white px-6 text-sm font-semibold hover:bg-[#111B21]/5 disabled:opacity-50"
          >
            {loading ? "Carregando…" : failed ? "Tentar de novo" : "Ver mais"}
          </button>
        </div>
      ) : null}
    </FeedSpotProvider>
  )
}
