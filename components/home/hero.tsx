import { Suspense } from "react"
import Link from "next/link"
import { GroupChat, GroupChatWithStickers } from "@/components/home/group-chat"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { AudioLinesIcon } from "@/components/icons/audio-lines"
import { CompassIcon } from "@/components/icons/custom"
import { Button } from "@/components/ui/button"
import { freeRuleLabel } from "@/lib/free-quota"
import { publicConfig } from "@/lib/public-config"

export async function Hero() {
  const { envios } = await publicConfig()
  return (
    <section className="grid items-center gap-10 pt-10 pb-4 sm:pt-16 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
      <div>
        <p className="inline-flex items-center gap-2 rounded-full bg-[#E6FFDA] px-3 py-1 text-sm font-semibold text-[#103928]">
          <span className="size-2 rounded-full bg-[#25D366]" aria-hidden="true" />
          {freeRuleLabel(envios)}, no WhatsApp
        </p>
        <h1 className="mt-5 max-w-2xl text-[2.6rem] leading-[1.05] font-bold tracking-tight text-balance text-[#111B21] sm:text-6xl">
          Seu vídeo vira
          <br />
          <span className="text-[#008069]">figurinha com áudio</span>
        </h1>
        <p className="mt-5 max-w-xl text-lg leading-relaxed text-[#111B21]/75">
          Cole o link de um TikTok ou Reels, ou envie um vídeo do celular. Escolha o trecho e a figurinha chega com o som original no seu WhatsApp.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button asChild className="h-12 w-full px-6 text-base sm:w-auto">
            <Link href="/criar">
              Criar figurinha
              <AnimatedIcon icon={AudioLinesIcon} />
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-12 w-full px-6 text-base sm:w-auto">
            <Link href="/feed">
              Ver o feed
              <AnimatedIcon icon={CompassIcon} />
            </Link>
          </Button>
        </div>
      </div>
      <Suspense fallback={<GroupChat />}>
        <GroupChatWithStickers />
      </Suspense>
    </section>
  )
}
