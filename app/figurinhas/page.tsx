import type { Metadata } from "next"
import { Suspense } from "react"
import { redirect } from "next/navigation"
import { AccountTabs } from "@/components/account/account-tabs"
import { GalleryMessage, GallerySkeleton } from "@/components/gallery/gallery-state"
import { MyStickerGrid } from "@/components/stickers/my-sticker-grid"
import { getCurrentUser } from "@/lib/auth"
import { listMyStickers } from "@/lib/my-stickers"

export const metadata: Metadata = {
  title: "Minhas figurinhas · Figurinhas com áudio",
  robots: { index: false },
}

export default function FigurinhasPage() {
  return (
    <div className="py-6">
      <AccountTabs current="/figurinhas" />
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Minhas figurinhas</h1>
      <p className="mt-2 max-w-xl text-[#111B21]/70">
        As figurinhas que você criou conectado. As públicas aparecem no feed; as privadas, só aqui e nos seus pacotes.
      </p>
      <Suspense
        fallback={
          <div className="mt-6">
            <GallerySkeleton />
          </div>
        }
      >
        <StickerList />
      </Suspense>
    </div>
  )
}

async function StickerList() {
  const user = await getCurrentUser()
  if (!user) redirect("/entrar?volta=%2Ffigurinhas")
  const stickers = await listMyStickers(user.id).catch(() => null)
  if (stickers === null) {
    return (
      <p role="alert" className="mt-6 rounded-2xl bg-[#FDECEC] p-4 text-[#7a1717]">
        Não deu para carregar suas figurinhas. Atualize a página.
      </p>
    )
  }
  if (stickers.length === 0) {
    return (
      <div className="mt-6">
        <GalleryMessage
          title="Nenhuma figurinha ainda"
          body="As próximas que você criar conectado ficam guardadas aqui, públicas ou privadas."
          action
        />
      </div>
    )
  }
  return <MyStickerGrid stickers={stickers} />
}
