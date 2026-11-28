import Link from "next/link"
import { Button } from "@/components/ui/button"

export function Hero() {
  return (
    <section className="pt-8 pb-2 sm:pt-12">
      <p className="text-sm font-semibold tracking-wide text-[#128C7E]">Figurinhas com som</p>
      <h1 className="mt-2 max-w-2xl text-4xl font-semibold tracking-tight text-balance text-[#111B21] sm:text-5xl sm:leading-[1.05]">
        Seu vídeo vira figurinha com som.
      </h1>
      <p className="mt-4 max-w-xl text-base leading-relaxed text-[#111B21]/75 sm:text-lg">
        Sobe um Reels, um TikTok ou um meme, corta em até 8 segundos e manda no WhatsApp. Sem conta.
      </p>
      <div className="mt-6">
        <Button asChild className="h-11 bg-[#25D366] px-4 text-[#111B21] hover:bg-[#1ebe5d]">
          <Link href="/criar">Criar figurinha</Link>
        </Button>
      </div>
    </section>
  )
}
