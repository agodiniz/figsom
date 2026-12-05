import type { Metadata } from "next"
import { TrackCriar } from "@/components/analytics/track-criar"
import { VideoEditor } from "@/components/editor/video-editor"

export const metadata: Metadata = {
  title: "Criar figurinha · Figurinhas com áudio",
  description: "Escolha o trecho de um vídeo ou link e receba a figurinha com som no WhatsApp.",
}

export default function CriarPage() {
  return (
    <div className="py-6">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Criar figurinha</h1>
      <p className="mt-2 max-w-xl text-[#111B21]/75">
        Cole o link de um vídeo do TikTok ou do Instagram, escolha o trecho e receba a figurinha com som no WhatsApp.
      </p>
      <TrackCriar />
      <VideoEditor />
    </div>
  )
}
