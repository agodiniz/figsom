import type { Metadata } from "next"
import { VideoEditor } from "@/components/editor/video-editor"

export const metadata: Metadata = {
  title: "Criar figurinha · Figurinhas com áudio",
  description: "Corta, enquadra e exporta uma figurinha com som no seu celular.",
}

export default function CriarPage() {
  return (
    <div className="py-6">
      <h1 className="text-3xl font-semibold tracking-tight">Criar figurinha</h1>
      <p className="mt-2 max-w-xl text-[#111B21]/75">
        Cole o link de um vídeo do TikTok, Instagram ou YouTube, escolha o trecho e mande no WhatsApp.
      </p>
      <VideoEditor />
    </div>
  )
}
