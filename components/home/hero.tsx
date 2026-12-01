import { Suspense } from "react"
import Link from "next/link"
import { GroupChat, GroupChatWithStickers } from "@/components/home/group-chat"
import { ArrowDown } from "lucide-react"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { ChevronRightIcon } from "@/components/icons/chevron-right"
import { Button } from "@/components/ui/button"

export function Hero() {
  return (
    <section className="grid items-center gap-10 pt-10 pb-4 sm:pt-16 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
      <div>
        <p className="inline-flex items-center gap-2 rounded-full bg-[#E6FFDA] px-3 py-1 text-sm font-semibold text-[#103928]">
          <span className="size-2 rounded-full bg-[#25D366]" aria-hidden="true" />
          Sem conta, direto do celular
        </p>
        <h1 className="mt-5 max-w-2xl text-[2.6rem] leading-[1.05] font-bold tracking-tight text-balance text-[#111B21] sm:text-6xl">
          Seu vídeo vira
          <br />
          <span className="text-[#008069]">figurinha com áudio</span>
        </h1>
        <p className="mt-5 max-w-xl text-lg leading-relaxed text-[#111B21]/75">
          Sobe um Reels, um TikTok ou um meme, corta em até 8 segundos e manda no WhatsApp com o som original.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button asChild className="h-12 w-full px-6 text-base sm:w-auto">
            <Link href="/criar">
              Criar figurinha
              <AnimatedIcon icon={ChevronRightIcon} />
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-12 w-full px-6 text-base sm:w-auto">
            <Link href="#galeria-titulo">
              Ver a galeria
              <ArrowDown className="size-5" aria-hidden="true" />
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
