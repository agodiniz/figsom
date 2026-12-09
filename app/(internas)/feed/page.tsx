import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { redirect } from "next/navigation"
import { FeedOpened } from "@/components/feed/feed-opened"
import { PullToRefresh } from "@/components/layout/pull-to-refresh"
import { FeedHeader, HomeFeed } from "@/components/feed/home-feed"
import { FeedSkeleton, GalleryMessage } from "@/components/gallery/gallery-state"
import { getCurrentUser } from "@/lib/auth"
import { followingCount, myHandle } from "@/lib/profiles-db"
import { readFeedViewer } from "@/lib/seen-stickers-server"
import { listCreatorStickers, listStickers } from "@/lib/stickers"

export const metadata: Metadata = {
  title: "Figurinhas com áudio para WhatsApp · Feed",
  description:
    "Milhares de figurinhas com som para WhatsApp: memes, reações, bom dia, futebol e muito mais. Ouça e receba grátis no seu WhatsApp.",
  alternates: { canonical: "/feed" },
}

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value
}

/**
 * O feed, como a home do Instagram: "Para você" (quem a conta segue e sugestões) e "Seguindo". Puxar no topo atualiza. Tocar na figurinha abre o
 * modo Assistir. A grade com busca (o feed antigo) virou o /explorar: links antigos com ?q=, ?categoria= ou ?tag= vão
 * para lá.
 */
export default function FeedPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className="pt-2 pb-6" aria-labelledby="feed">
      <h1 id="feed" className="sr-only">
        Feed
      </h1>
      <FeedOpened surface="para_voce" />
      <PullToRefresh surface="para_voce">
        <Suspense fallback={<FeedSkeleton />}>
          <FeedSection searchParams={searchParams} />
        </Suspense>
      </PullToRefresh>
    </section>
  )
}

async function FeedSection({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const legacy = new URLSearchParams()
  for (const key of ["q", "categoria", "tag"]) {
    const value = first(params[key])
    if (value) legacy.set(key, value)
  }
  if (legacy.size) redirect(`/explorar?${legacy.toString()}`)
  if (first(params.aba) === "seguindo") return <FollowingFeed />

  const result = await listStickers({ search: null, category: null, ...(await readFeedViewer()) })
  return (
    <>
      <FeedHeader tab="para-voce" />
      {result.error ? (
        <GalleryMessage title="O feed não carregou." body="Tenta atualizar a página." />
      ) : !result.databaseConfigured ? (
        <GalleryMessage
          title="O feed ainda não está ligado a um banco."
          body="Dá para criar e baixar sua figurinha do mesmo jeito. A publicação entra no ar quando o Neon estiver configurado."
          action
        />
      ) : result.stickers.length === 0 ? (
        <GalleryMessage
          title="Nenhuma figurinha por aqui ainda."
          body="Quando alguém publicar, ela aparece neste feed. Quer ser a primeira?"
          action
        />
      ) : (
        <HomeFeed key="para-voce" tab="para-voce" stickers={result.stickers} nextCursor={result.nextCursor} />
      )}
    </>
  )
}

/** Aba "Seguindo": figurinhas públicas de quem a conta segue, das mais novas para as mais velhas. */
async function FollowingFeed() {
  const user = await getCurrentUser()
  if (!user) {
    return (
      <>
        <FeedHeader tab="seguindo" />
        <FollowingMessage
          title="Entre para ver quem você segue."
          body="Com conta, você segue quem faz as figurinhas que você curte e vê as novas delas aqui."
          href="/entrar?volta=%2Ffeed%3Faba%3Dseguindo"
          label="Entrar"
        />
      </>
    )
  }
  const [page, count, handle] = await Promise.all([
    listCreatorStickers({ followerId: user.id }, user.id, null),
    followingCount(user.id).catch(() => 0),
    myHandle(user.id).catch(() => null),
  ])
  return (
    <>
      <FeedHeader tab="seguindo" />
      {page.error ? (
        <GalleryMessage title="Não deu para carregar quem você segue." body="Tenta atualizar a página." />
      ) : page.stickers.length > 0 ? (
        <HomeFeed key="seguindo" tab="seguindo" stickers={page.stickers} nextCursor={page.nextCursor} />
      ) : count === 0 ? (
        <FollowingMessage
          title="Você ainda não segue ninguém."
          body="No Explorar, busque perfis ou toque no @ de quem fez uma figurinha e depois em Seguir. As novas dessa pessoa aparecem aqui."
          href="/explorar"
          label="Explorar"
          extra={handle ? null : { href: "/perfil/editar", label: "Ativar o meu perfil" }}
        />
      ) : (
        <FollowingMessage
          title="Ainda não tem figurinha nova de quem você segue."
          body="Quando publicarem, elas aparecem aqui. Enquanto isso, veja o que está em alta no Para você."
          href="/feed"
          label="Ver o Para você"
        />
      )}
    </>
  )
}

function FollowingMessage({
  title,
  body,
  href,
  label,
  extra,
}: {
  title: string
  body: string
  href: string
  label: string
  extra?: { href: string; label: string } | null
}) {
  return (
    <div
      className="mx-auto mt-2 max-w-xl rounded-3xl border border-dashed border-[#008069]/30 bg-white px-5 py-10 text-center sm:px-10"
      data-testid="following-empty"
    >
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#111B21]/70">{body}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Link
          href={href}
          className="inline-flex h-11 items-center rounded-full bg-[#25D366] px-5 text-sm font-semibold text-[#111B21] hover:bg-[#1ebe5d]"
        >
          {label}
        </Link>
        {extra ? (
          <Link
            href={extra.href}
            className="inline-flex h-11 items-center rounded-full border border-[#111B21]/15 px-5 text-sm font-semibold hover:bg-[#111B21]/5"
          >
            {extra.label}
          </Link>
        ) : null}
      </div>
    </div>
  )
}
