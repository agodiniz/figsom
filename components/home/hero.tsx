import Link from "next/link"
import { Logo } from "@/components/brand/logo"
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
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Button asChild className="h-12 px-6 text-base">
            <Link href="/criar">Criar figurinha</Link>
          </Button>
          <Button asChild variant="outline" className="h-12 px-6 text-base">
            <Link href="#galeria-titulo">Ver a galeria</Link>
          </Button>
        </div>
      </div>
      <PhonePreview />
    </section>
  )
}

/** Ilustração de uma conversa recebendo a figurinha. Decorativa. */
function PhonePreview() {
  return (
    <div className="relative mx-auto w-full max-w-[19rem]" aria-hidden="true">
      <div className="absolute -inset-6 -z-10 rounded-[3rem] bg-[#E6FFDA]" />
      <div className="rounded-[2.5rem] bg-[#111B21] p-2.5 shadow-[0_30px_60px_-30px_rgba(16,57,40,0.6)]">
        <div className="overflow-hidden rounded-[2rem] bg-[#F0EBE3]">
          <div className="flex items-center gap-2.5 bg-[#103928] px-4 py-3 text-white">
            <div className="grid size-8 place-items-center rounded-full bg-[#FCF5EB]">
              <Logo className="size-6" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">Turma do meme</p>
              <p className="text-[11px] text-white/70">digitando…</p>
            </div>
          </div>
          <div className="flex flex-col gap-2.5 px-3 py-4">
            <p className="max-w-[80%] self-start rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-[13px] text-[#111B21] shadow-sm">
              manda aquela do gato 😂
            </p>
            <div className="self-end">
              <div className="grid size-32 place-items-center rounded-3xl bg-[#111B21]/5">
                <Logo className="size-20" />
              </div>
              <p className="mt-1 flex items-center justify-end gap-1 text-[11px] font-semibold text-[#008069]">
                🔊 tocando com som
              </p>
            </div>
            <p className="max-w-[80%] self-start rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-[13px] text-[#111B21] shadow-sm">
              KKKKKKK com áudio é outro nível
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
