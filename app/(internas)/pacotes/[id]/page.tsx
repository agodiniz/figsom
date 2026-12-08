import type { Metadata } from "next"
import { Suspense } from "react"
import Link from "next/link"
import { headers } from "next/headers"
import { notFound } from "next/navigation"
import { after } from "next/server"
import { StickerWall } from "@/components/feed/sticker-wall"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { BookmarkPlusIcon } from "@/components/icons/bookmark-plus"
import { CompassIcon } from "@/components/icons/custom"
import { WhatsappConfirmHint } from "@/components/account/whatsapp-confirm-hint"
import { PackHeader } from "@/components/packs/pack-header"
import { PackStickerGrid } from "@/components/packs/pack-sticker-grid"
import { PublicPackHeader } from "@/components/packs/public-pack-header"
import { SharePackButton } from "@/components/packs/share-pack-button"
import { getCurrentUser } from "@/lib/auth"
import { isUuid } from "@/lib/pack-rules"
import { getPublicPack, packViewerKey, packViewers, recordPackView } from "@/lib/home-activity"
import { getPack } from "@/lib/packs"
import { safeErrorMessage } from "@/lib/sanitize"
import { botNumber } from "@/lib/whatsapp-bot"

// Página dinâmica: o dono vê o pacote dele para editar; quem abre o link de outra pessoa vê o pacote aberto, com o
// nome de quem fez, e recebe tudo pelo bot. Renderiza na hora do pedido.
export const instant = false

export const metadata: Metadata = {
  title: "Pacote · Figurinhas com áudio",
  robots: { index: false },
}

export default function PacotePage({ params }: PageProps<"/pacotes/[id]">) {
  return (
    <div className="py-6">
      <Suspense fallback={<div className="mt-4 h-40 animate-pulse rounded-[2rem] bg-[#111B21]/8" />}>
        <PackDetail params={params} />
      </Suspense>
    </div>
  )
}

async function PackDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isUuid(id)) notFound()
  const user = await getCurrentUser()
  const pack = user ? await getPack(user.id, id) : null
  if (!pack) return <SharedPack id={id} userId={user?.id ?? null} />
  const viewers = pack.stickers.length > 0 ? await packViewers(pack.id).catch(() => 0) : 0

  return (
    <>
      <PackHeader
        id={pack.id}
        name={pack.name}
        count={pack.stickers.length}
        botReady={Boolean(botNumber())}
      />
      {pack.stickers.length > 0 ? (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          <SharePackButton id={pack.id} name={pack.name} />
          <p className="text-sm text-[#111B21]/65" data-testid="pack-viewers">
            {viewers === 0
              ? "Mande o link no grupo: quem abrir vê que foi você que fez."
              : `Aberto por ${viewers === 1 ? "1 pessoa" : `${viewers} pessoas`} · você é o figurinheiro do grupo.`}
          </p>
        </div>
      ) : null}
      {pack.stickers.length > 0 ? <WhatsappConfirmHint className="mt-4" /> : null}
      {pack.stickers.length === 0 ? (
        <div className="mt-8 grid justify-items-center gap-2 rounded-[2rem] bg-white p-8 text-center ring-1 ring-[#111B21]/8">
          <span className="grid size-14 place-items-center rounded-full bg-[#E6FFDA] text-[#008069]">
            <AnimatedIcon icon={BookmarkPlusIcon} size={26} autoplay />
          </span>
          <p className="mt-1 text-lg font-semibold">Pacote vazio</p>
          <p className="max-w-sm text-sm text-[#111B21]/65">
            No feed, toque em salvar no pacote de uma figurinha e escolha {pack.name}. Depois é só receber
            todas de uma vez no WhatsApp.
          </p>
          <Link
            href="/feed"
            className="mt-3 inline-flex h-11 items-center gap-1.5 rounded-full bg-[#25D366] px-5 text-sm font-semibold text-[#111B21] transition-colors hover:bg-[#1ebe5d]"
          >
            Escolher figurinhas no feed
            <AnimatedIcon icon={CompassIcon} size={16} />
          </Link>
        </div>
      ) : (
        <PackStickerGrid packId={pack.id} stickers={pack.stickers} />
      )}
    </>
  )
}

/** Pacote de outra pessoa, aberto pelo link. Conta quem abriu (uma vez por pessoa) depois de responder. */
async function SharedPack({ id, userId }: { id: string; userId: string | null }) {
  const pack = await getPublicPack(id, userId).catch(() => null)
  if (!pack) notFound()
  if (pack.ownerId !== userId) {
    const viewer = packViewerKey(userId, await headers())
    after(() =>
      recordPackView(pack.id, viewer).catch((error) => console.error("recordPackView failed", safeErrorMessage(error))),
    )
  }
  return (
    <>
      <PublicPackHeader id={pack.id} name={pack.name} ownerName={pack.ownerName} count={pack.stickers.length} />
      <div className="mt-8">
        <StickerWall stickers={pack.stickers} testId="public-pack-grid" surface="pacote" />
      </div>
    </>
  )
}
