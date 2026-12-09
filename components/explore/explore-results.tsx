"use client"

import Link from "next/link"
import { useEffect } from "react"
import { Logo } from "@/components/brand/logo"
import { FeedSpotProvider } from "@/components/feed/feed-spot"
import { FollowButton } from "@/components/profile/follow-button"
import { ProfileAvatar } from "@/components/profile/profile-avatar"
import type { ProfileResult, TagResult } from "@/lib/explore-db"
import { track } from "@/lib/analytics"
import { tagOrigin } from "@/lib/feed-analytics"
import { formatCount } from "@/lib/format"
import { profilePath } from "@/lib/profiles"
import { tagCategory, tagPath } from "@/lib/tags"

export type ExploreKind = "figurinhas" | "perfis" | "tags"

/** Endereço da busca do Explorar numa aba. */
export function exploreHref(query: string, kind: ExploreKind) {
  const text = query.trim()
  if (!text) return "/explorar"
  const params = new URLSearchParams({ q: text })
  if (kind !== "figurinhas") params.set("tipo", kind)
  return `/explorar?${params.toString()}`
}

/** Abas dos resultados, como as do Instagram: Figurinhas, Perfis e Tags. */
export function ExploreTabs({ query, active }: { query: string; active: ExploreKind }) {
  const tabs: { key: ExploreKind; label: string }[] = [
    { key: "figurinhas", label: "Figurinhas" },
    { key: "perfis", label: "Perfis" },
    { key: "tags", label: "Tags" },
  ]
  return (
    <nav aria-label="Tipo de resultado" className="-mx-4 mb-3 grid grid-cols-3 border-b border-[#111B21]/10">
      {tabs.map((tab) => {
        const current = tab.key === active
        return (
          <Link
            key={tab.key}
            href={exploreHref(query, tab.key)}
            replace
            scroll={false}
            aria-current={current ? "page" : undefined}
            data-testid={`explore-tab-${tab.key}`}
            className={`relative grid h-11 place-items-center text-[15px] font-bold outline-none transition-colors focus-visible:underline ${
              current ? "text-[#111B21]" : "text-[#111B21]/50 hover:text-[#111B21]/75"
            }`}
          >
            {tab.label}
            {current ? <span aria-hidden="true" className="absolute inset-x-6 bottom-0 h-[3px] rounded-full bg-[#25D366]" /> : null}
          </Link>
        )
      })}
    </nav>
  )
}

const LIST_SPOT = { superficie: "perfil", posicao: null } as const

/**
 * feed_busca_feita das abas Perfis e Tags (a de Figurinhas sai do mosaico): só o tamanho do termo e quantos vieram,
 * nunca o texto. Uma vez por termo e aba.
 */
function useSearchTracked(query: string, aba: "perfis" | "tags", count: number, extras: Record<string, boolean> = {}) {
  useEffect(() => {
    track("feed_busca_feita", {
      termo_tamanho: Array.from(query).length,
      aba,
      tipo: aba === "perfis" ? "perfil" : "hashtag",
      qtd_resultados: count,
      tem_mais: false,
      ...extras,
    })
    // Uma vez por termo e aba.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, aba])
}

/** Aba "Perfis": foto, nome, @apelido, seguidores e figurinhas, e Seguir. O perfil da casa vem com a logo. */
export function ProfileResults({ people, query }: { people: ProfileResult[]; query: string }) {
  useSearchTracked(query, "perfis", people.length, { tem_perfil_casa: people.some((person) => person.house) })
  if (people.length === 0) {
    return <EmptyResults title={`Nenhum perfil com “${query.slice(0, 60)}”.`} body="Tenta o @apelido ou outro nome." />
  }
  return (
    <FeedSpotProvider value={LIST_SPOT}>
      <ul className="-mx-4 sm:mx-0" data-testid="explore-profiles">
        {people.map((person, index) => (
          <li key={person.handle} className="relative flex items-center gap-3 px-4 py-2.5 hover:bg-[#111B21]/[0.03] sm:rounded-2xl">
            {person.house ? (
              <span className="grid size-14 shrink-0 place-items-center rounded-full bg-white ring-1 ring-[#111B21]/10">
                <Logo className="size-10" />
              </span>
            ) : (
              <ProfileAvatar handle={person.handle} url={person.avatarUrl} className="size-14 text-xl" />
            )}
            <Link
              href={profilePath(person.handle)}
              onClick={() =>
                track("feed_busca_resultado_aberto", {
                  aba: "perfis",
                  posicao: index + 1,
                  perfil_casa: Boolean(person.house),
                  segue: person.following,
                })
              }
              className="min-w-0 flex-1 outline-none after:absolute after:inset-0 focus-visible:underline"
            >
              <span className="block truncate font-bold">{person.house ? person.handle : `@${person.handle}`}</span>
              <span className="block truncate text-sm text-[#111B21]/60">
                {person.house
                  ? `Perfil oficial · ${formatCount(person.stickerCount)} figurinhas`
                  : [
                      person.name,
                      person.followerCount ? `${formatCount(person.followerCount)} ${person.followerCount === 1 ? "seguidor" : "seguidores"}` : null,
                      person.stickerCount ? `${formatCount(person.stickerCount)} ${person.stickerCount === 1 ? "figurinha" : "figurinhas"}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
              </span>
            </Link>
            {person.mine || person.house ? null : (
              <div className="relative z-10">
                <FollowButton handle={person.handle} initial={person.following} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </FeedSpotProvider>
  )
}

/** Aba "Tags": #tag e quantas figurinhas tem, como no Instagram. */
export function TagResults({ tags, query }: { tags: TagResult[]; query: string }) {
  useSearchTracked(query, "tags", tags.length)
  if (tags.length === 0) {
    return (
      <EmptyResults
        title={`Nenhuma hashtag com “${query.slice(0, 60)}”.`}
        body="Tenta #memes, #futebol ou #bomdia. Quem publica pode pôr #palavras no nome da figurinha."
      />
    )
  }
  return (
    <ul className="-mx-4 sm:mx-0" data-testid="explore-tags">
      {tags.map((item, index) => (
        <li key={item.tag}>
          <Link
            href={tagPath(item.tag, "busca")}
            onClick={() =>
              track("feed_busca_resultado_aberto", {
                aba: "tags",
                posicao: index + 1,
                eh_categoria: Boolean(tagCategory(item.tag)),
                qtd_figurinhas: item.count,
              })
            }
            className="flex items-center gap-3 px-4 py-2.5 outline-none hover:bg-[#111B21]/[0.03] focus-visible:bg-[#111B21]/5 sm:rounded-2xl"
          >
            <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-full border border-[#111B21]/15 text-2xl font-bold">
              #
            </span>
            <span className="min-w-0">
              <span className="block truncate font-bold">#{item.tag}</span>
              <span className="block truncate text-sm text-[#111B21]/60">
                {formatCount(item.count)} {item.count === 1 ? "figurinha" : "figurinhas"}
                {item.label ? ` · ${item.label}` : ""}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/**
 * Topo de /explorar?tag=: a #tag e quantas figurinhas tem. Manda o feed_tag_aberta: a categoria só quando a tag é
 * uma (a #palavra escrita num nome não vai para o PostHog), quantas figurinhas e de onde veio (`de` do link).
 */
export function TagHeader({ tag, count, from }: { tag: string; count: number; from: string | null }) {
  useEffect(() => {
    const category = tagCategory(tag)
    track("feed_tag_aberta", {
      eh_categoria: Boolean(category),
      categoria: category,
      qtd_figurinhas: count,
      origem: tagOrigin(from),
    })
    // Uma vez por tag.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tag])
  return (
    <div className="mb-4 flex items-center gap-4 px-1">
      <span aria-hidden="true" className="grid size-20 shrink-0 place-items-center rounded-full border border-[#111B21]/15 bg-white text-4xl font-bold">
        #
      </span>
      <div className="min-w-0">
        <h2 className="truncate text-2xl font-extrabold">#{tag}</h2>
        <p className="text-sm text-[#111B21]/60">
          {formatCount(count)} {count === 1 ? "figurinha" : "figurinhas"}
        </p>
      </div>
    </div>
  )
}

function EmptyResults({ title, body }: { title: string; body: string }) {
  return (
    <div className="px-4 py-12 text-center">
      <p className="text-lg font-bold">{title}</p>
      <p className="mx-auto mt-2 max-w-sm text-sm text-[#111B21]/65">{body}</p>
    </div>
  )
}
