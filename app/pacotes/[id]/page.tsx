import type { Metadata } from "next"
import { Suspense } from "react"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { ChevronLeftIcon } from "@/components/icons/chevron-left"
import { ClapIcon } from "@/components/icons/clap"
import { PackHeader } from "@/components/packs/pack-header"
import { PackStickerGrid } from "@/components/packs/pack-sticker-grid"
import { getCurrentUser } from "@/lib/auth"
import { isUuid } from "@/lib/pack-rules"
import { getPack } from "@/lib/packs"
import { botNumber, packChatHref } from "@/lib/whatsapp-bot"

// Página privada e dinâmica: o cabeçalho lê o caminho, então ela renderiza na hora do pedido.
export const instant = false

export const metadata: Metadata = {
  title: "Pacote · Figurinhas com áudio",
  robots: { index: false },
}

export default function PacotePage({ params }: PageProps<"/pacotes/[id]">) {
  return (
    <div className="py-6">
      <Link
        href="/pacotes"
        className="-ml-2 inline-flex h-10 items-center gap-1 rounded-full px-2 text-sm font-semibold text-[#008069] hover:bg-[#008069]/8"
      >
        <AnimatedIcon icon={ChevronLeftIcon} size={16} />
        Meus pacotes
      </Link>
      <Suspense fallback={<div className="mt-4 h-40 animate-pulse rounded-[2rem] bg-[#111B21]/8" />}>
        <PackDetail params={params} />
      </Suspense>
    </div>
  )
}

async function PackDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await getCurrentUser()
  if (!user) redirect(`/entrar?volta=${encodeURIComponent(`/pacotes/${id}`)}`)
  if (!isUuid(id)) notFound()
  const pack = await getPack(user.id, id)
  if (!pack) notFound()

  return (
    <>
      <PackHeader
        id={pack.id}
        name={pack.name}
        count={pack.stickers.length}
        whatsappHref={pack.stickers.length > 0 ? packChatHref(pack.id, pack.name) : null}
        botReady={Boolean(botNumber())}
      />
      {pack.stickers.length === 0 ? (
        <div className="mt-8 rounded-[2rem] bg-white p-8 text-center ring-1 ring-[#111B21]/8">
          <p className="text-lg font-semibold">Pacote vazio.</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-[#111B21]/65">
            Na galeria, toque em salvar no pacote de uma figurinha e escolha {pack.name}.
          </p>
          <Link href="/" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[#008069] underline-offset-4 hover:underline">
            Ir para a galeria
            <AnimatedIcon icon={ClapIcon} size={16} />
          </Link>
        </div>
      ) : (
        <PackStickerGrid packId={pack.id} stickers={pack.stickers} />
      )}
    </>
  )
}
