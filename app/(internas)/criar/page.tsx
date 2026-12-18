import type { Metadata } from "next"
import { Suspense } from "react"
import { TrackCriar } from "@/components/analytics/track-criar"
import { ReadySticker } from "@/components/editor/ready-sticker"
import { VideoEditor } from "@/components/editor/video-editor"
import { getCurrentUser } from "@/lib/auth"
import { getMySticker } from "@/lib/my-stickers"
import { isUuid } from "@/lib/pack-rules"
import { READY_PARAM } from "@/lib/resume-send"

export const metadata: Metadata = {
  title: "Criar figurinha com áudio para WhatsApp grátis · Figurinhas com áudio",
  description:
    "Transforme um vídeo do celular, do TikTok ou do Instagram em figurinha com som para WhatsApp. Escolha o trecho e receba grátis no seu número.",
  alternates: { canonical: "/criar" },
}

export default function CriarPage({ searchParams }: PageProps<"/criar">) {
  return (
    <div className="py-6">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Criar figurinha</h1>
      <p className="mt-2 max-w-xl text-[#111B21]/75">
        Cole o link de um vídeo do TikTok ou do Instagram, escolha o trecho e receba a figurinha com som no WhatsApp.
      </p>
      <TrackCriar />
      <Suspense fallback={null}>
        <ReadyFromLogin searchParams={searchParams} />
      </Suspense>
      <VideoEditor />
    </div>
  )
}

/** Quem criou sem conta e entrou pelo link do WhatsApp volta para a figurinha pronta (lib/resume-send.ts). */
async function ReadyFromLogin({ searchParams }: { searchParams: PageProps<"/criar">["searchParams"] }) {
  const id = (await searchParams)[READY_PARAM]
  if (!isUuid(id)) return null
  const user = await getCurrentUser()
  if (!user) return null
  const sticker = await getMySticker(user.id, id).catch(() => null)
  return sticker ? <ReadySticker sticker={sticker} /> : null
}
