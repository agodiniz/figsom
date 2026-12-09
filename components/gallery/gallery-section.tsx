import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { FeedExplore } from "@/components/feed/feed-explore"
import { FeedSearch } from "@/components/feed/feed-search"
import { FeedTabs } from "@/components/feed/feed-tabs"
import { GalleryMessage } from "@/components/gallery/gallery-state"
import { CreatorStickers } from "@/components/profile/creator-stickers"
import Link from "next/link"
import { getCurrentUser } from "@/lib/auth"
import { followingCount, myHandle } from "@/lib/profiles-db"
import { searchFilters } from "@/lib/search-link"
import { readFeedViewer } from "@/lib/seen-stickers-server"
import { listCreatorStickers, listStickers } from "@/lib/stickers"

export type GallerySearchParams = Promise<{ [key: string]: string | string[] | undefined }>

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value
}

export async function GallerySection({ searchParams }: { searchParams: GallerySearchParams }) {
  const params = await searchParams
  if (first(params.aba) === "seguindo") return <FollowingSection />
  const query = (first(params.q) ?? "").trim().slice(0, 300)
  const host = (await headers()).get("host")?.replace(/:\d+$/, "")
  const { search, sourceLink, stickerId } = searchFilters(query, host)
  // Link de uma figurinha nossa colado na busca (ou compartilhado como /feed?q=...): abre a figurinha.
  if (stickerId) redirect(`/feed/${stickerId}`)
  const filtering = Boolean(search || sourceLink)

  const result = await listStickers({ search, sourceLink, category: null, ...(await readFeedViewer()) })
  if (result.error) {
    return (
      <GalleryMessage
        title="O feed não carregou."
        body="Tenta atualizar a página. Se o banco acabou de ser ligado, confere se a tabela stickers existe."
      />
    )
  }
  if (!result.databaseConfigured) {
    return (
      <GalleryMessage
        title="O feed ainda não está ligado a um banco."
        body="Dá para criar e baixar sua figurinha do mesmo jeito. A publicação entra no ar quando o Neon estiver configurado."
        action
      />
    )
  }
  if (result.stickers.length === 0 && !filtering) {
    return (
      <GalleryMessage
        title="Nenhuma figurinha por aqui ainda."
        body="Quando alguém publicar, ela aparece neste grid. Quer ser a primeira?"
        action
      />
    )
  }

  return (
    <>
      {filtering ? null : <FeedTabs active="explorar" />}
      {result.stickers.length === 0 ? (
        <>
          <FeedSearch query={query} />
          <GalleryMessage
            title={sourceLink ? "Nenhuma figurinha feita com esse link." : `Nenhuma figurinha com “${query.slice(0, 60)}” no nome.`}
            body={sourceLink ? "Que tal criar uma com esse vídeo? Cola o link na hora de criar." : "Tenta outro nome. Ou cria uma nova."}
            action
          />
        </>
      ) : (
        <FeedExplore
          key={`${query}|${result.stickers[0]?.id ?? ""}`}
          stickers={result.stickers}
          nextCursor={result.nextCursor}
          query={query}
        />
      )}
    </>
  )
}

/** Aba "Seguindo": figurinhas públicas de quem a conta segue, das mais novas para as mais velhas. */
async function FollowingSection() {
  const user = await getCurrentUser()
  if (!user) {
    return (
      <>
        <FeedTabs active="seguindo" />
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
      <FeedTabs active="seguindo" />
      {page.error ? (
        <GalleryMessage title="Não deu para carregar quem você segue." body="Tenta atualizar a página." />
      ) : page.stickers.length > 0 ? (
        <CreatorStickers
          stickers={page.stickers}
          nextCursor={page.nextCursor}
          surface="seguindo"
          testId="following-grid"
        />
      ) : count === 0 ? (
        <FollowingMessage
          title="Você ainda não segue ninguém."
          body="No feed, toque no @ de quem fez uma figurinha e depois em Seguir. As novas dessa pessoa aparecem aqui."
          href="/feed"
          label="Explorar o feed"
          extra={handle ? null : { href: "/perfil/editar", label: "Ativar o meu perfil" }}
        />
      ) : (
        <FollowingMessage
          title="Ainda não tem figurinha nova de quem você segue."
          body="Quando publicarem, elas aparecem aqui."
          href="/feed"
          label="Explorar o feed"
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
    <div className="mt-2 rounded-3xl border border-dashed border-[#008069]/30 bg-white px-5 py-10 text-center sm:px-10" data-testid="following-empty">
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
