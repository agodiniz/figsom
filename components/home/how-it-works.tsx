import Link from "next/link"
import { AnimatedIcon, type IconComponent } from "@/components/icons/animated-icon"
import { CompassIcon } from "@/components/icons/custom"
import { ChevronRightIcon } from "@/components/icons/chevron-right"
import { ScissorsIcon } from "@/components/icons/custom"
import { Link2Icon } from "@/components/icons/link-2"
import { SendIcon } from "@/components/icons/send"
import { freeRuleLabel } from "@/lib/free-quota"
import { publicConfig } from "@/lib/public-config"

type Step = {
  icon: IconComponent
  title: [string, string]
  text: string
  href: string
  cta: string
  /** Ícone do botão: ">" segue para o editor; o clap leva à galeria. */
  ctaIcon: IconComponent
}

const STEPS: Step[] = [
  {
    icon: Link2Icon,
    title: ["Escolha o vídeo", "ou cole um link"],
    text: "Vale vídeo do celular ou link do TikTok e do Instagram. O original não fica salvo. Também dá para mandar o link direto para o nosso número.",
    href: "/criar",
    cta: "Começar agora",
    ctaIcon: ChevronRightIcon,
  },
  {
    icon: ScissorsIcon,
    title: ["Corte o melhor", "pedaço"],
    text: "Ajuste o enquadramento quadrado e escolha o trecho. No WhatsApp, a figurinha toca até 5 segundos. O corte roda no seu aparelho.",
    href: "/criar",
    cta: "Abrir o editor",
    ctaIcon: ChevronRightIcon,
  },
  {
    icon: SendIcon,
    title: ["Receba no WhatsApp", "com o som original"],
    text: "Nosso número te manda a figurinha pronta para salvar, com o som original.",
    href: "/feed",
    cta: "Ver exemplos",
    ctaIcon: CompassIcon,
  },
]

export async function HowItWorks() {
  const { envios } = await publicConfig()
  return (
    <section className="mt-16" aria-labelledby="como-funciona">
      <h2 id="como-funciona" className="text-3xl font-bold tracking-tight sm:text-4xl">
        Como funciona
      </h2>
      <ol className="mt-8 grid gap-4 md:grid-cols-3">
        {STEPS.map((step, index) => {
          return (
            <li key={step.cta} className="flex flex-col rounded-[2rem] bg-white p-6 ring-1 ring-[#111B21]/5">
              <div className="flex items-center justify-between">
                <span className="grid size-12 place-items-center rounded-full bg-[#E6FFDA] text-[#103928]">
                  <AnimatedIcon icon={step.icon} />
                </span>
                <span className="text-sm font-semibold text-[#111B21]/65">0{index + 1}</span>
              </div>
              <h3 className="mt-6 text-2xl leading-tight font-bold tracking-tight">
                {step.title[0]}
                <br />
                {step.title[1]}
              </h3>
              <p className="mt-3 flex-1 leading-relaxed text-[#111B21]/70">{step.title[0] === "Receba no WhatsApp" ? `${step.text} ${freeRuleLabel(envios)}.` : step.text}</p>
              <Link
                href={step.href}
                className="mt-6 inline-flex h-11 items-center gap-1.5 self-start rounded-full border border-[#111B21] px-5 text-sm font-semibold transition-colors hover:bg-[#111B21]/5"
              >
                {step.cta}
                <AnimatedIcon icon={step.ctaIcon} size={16} />
              </Link>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
