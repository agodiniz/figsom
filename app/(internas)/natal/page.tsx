import type { Metadata } from "next"
import Link from "next/link"
import { MailOpen, PencilLine, Send, Sticker, Volume2 } from "lucide-react"
import { Logo } from "@/components/brand/logo"
import { Fir, Holly, Lights, Snow, Sparkle } from "@/components/natal/decor"
import { ExampleArt, HeroArt } from "@/components/natal/landing-art"
import { LandingNav } from "@/components/natal/landing-nav"
import { categoryPath } from "@/lib/seo"

const TITLE = "Dê um cartão de Natal que fala."
const DESCRIPTION =
  "Crie um cartão de Natal online com figurinhas que falam e a sua mensagem de feliz Natal. Fica pronto em 3 minutos e vai por link no WhatsApp."

export const metadata: Metadata = {
  title: "Cartão de Natal com áudio para WhatsApp: crie e mande o link",
  description: DESCRIPTION,
  alternates: { canonical: "/natal" },
  openGraph: { title: TITLE, description: DESCRIPTION },
}

const STEPS = [
  [Sticker, "Escolha as figurinhas", "Cole o link de um Reels ou TikTok de vocês, suba um vídeo ou pegue figurinhas prontas do acervo."],
  [PencilLine, "Escreva a mensagem", "O nome da pessoa, a sua mensagem de Natal e o envelope."],
  [Send, "Mande o link", "Pelo WhatsApp, no direct ou no amigo secreto. Ela abre o cartão e leva as figurinhas."],
] as const

const EXAMPLES = [
  {
    title: "Para o namorado",
    text: "A risada, o “te amo” e o áudio da viagem.",
    art: { paper: "#C42B24", flap: "#A8211B", seal: "#F2B84B", sealInk: "#103928", label: "Para a Camila, de Tiago", stickers: ["papai-noel", "arvore"] },
  },
  {
    title: "Para o amigo secreto",
    text: "O bordão do grupo, o “sextou” e o brinde.",
    art: { paper: "#1B6B47", flap: "#155437", seal: "#F2B84B", sealInk: "#103928", label: "Para a Camila, de Tiago", stickers: ["panetone", "presente"] },
  },
  {
    title: "Para a família",
    text: "O “bom dia” da mãe e o tio do pavê.",
    art: { paper: "#F2B84B", flap: "#DE9F2E", seal: "#D7332B", sealInk: "#FFFFFF", label: "Para a Camila, de Tiago", stickers: ["rena", "ceia"] },
  },
] as const

const IDEAS = [
  "A risada mais escandalosa dele",
  "O “bom dia” da sua mãe no grupo",
  "Aquele áudio da viagem",
  "O bordão do amigo secreto",
  "O seu cachorro latindo “feliz Natal”",
]

/** Mensagens prontas, pelos temas que mais sobem no Google em dezembro. Cabem no limite do cartão (MESSAGE_MAX). */
const MESSAGES = [
  ["Mensagem curta de feliz Natal", "Feliz Natal! Que não falte abraço, comida boa e motivo para rir."],
  [
    "Mensagem de Natal emocionante",
    "Este ano passou voando, mas guardei os melhores sons dele aqui. Em quase todos tem você. Feliz Natal, e obrigado por estar perto.",
  ],
  [
    "Para uma amiga ou um amigo",
    "Feliz Natal para quem ouve meus áudios de cinco minutos até o fim. Que a nossa amizade continue fazendo barulho.",
  ],
  ["Para filha ou filho", "Meu melhor presente chegou no dia em que você nasceu. Feliz Natal, meu amor. Aperta o play e ri comigo."],
  ["Para quem trabalha com você", "Obrigado pela parceria o ano todo. Feliz Natal, bom descanso e nada de reunião até janeiro."],
  [
    "Mensagem de Natal e Ano Novo 2027",
    "Feliz Natal e próspero Ano Novo! Que 2027 traga saúde, paz e muitas histórias novas para a gente contar.",
  ],
] as const

const FAQ = [
  [
    "Como criar um cartão de Natal online?",
    "Escolha as figurinhas, escreva a mensagem e pague no Pix. Tudo pelo navegador, sem instalar nada. O cartão vira um link para mandar no WhatsApp.",
  ],
  ["Quanto custa?", "A partir de R$ 24,90, pagamento único no Pix."],
  ["O que eu ganho além do cartão?", "30 dias do Plano Ilimitado: envio sem limite, todos os pacotes e sem anúncios."],
  ["Quem vê as figurinhas?", "As que você cria no cartão são privadas: não aparecem no feed, no perfil nem no Google."],
  ["A pessoa precisa pagar ou instalar algo?", "Não. Ela abre o link e, se quiser, recebe as figurinhas no WhatsApp de graça."],
  ["Até quando o cartão fica no ar?", "Enquanto o Figurinhas com Áudio estiver no ar. As figurinhas que a pessoa pegar ficam no WhatsApp dela."],
  ["E se der problema?", "Devolvemos o Pix. Fale com a gente pelo WhatsApp."],
] as const

const LEGAL = [
  ["/termos", "Termos de Uso"],
  ["/privacidade", "Política de Privacidade"],
  ["/cookies", "Preferências de cookies"],
  ["/remocao", "Pedir remoção de conteúdo"],
] as const

function Cta({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/natal/montar"
      className={`inline-flex h-15 items-center justify-center gap-2.5 rounded-full bg-[#25D366] px-7 text-lg font-extrabold text-[#103928] hover:bg-[#1ebe5d] lg:h-18 lg:text-[21px] ${className}`}
    >
      <MailOpen aria-hidden="true" className="size-6" />
      Criar meu cartão
    </Link>
  )
}

function Heading({ kicker, children, tone }: { kicker: string; children: string; tone: "cream" | "dark" }) {
  return (
    <div className="grid gap-3.5">
      <p className={`text-sm font-extrabold tracking-wide uppercase ${tone === "cream" ? "text-[#D7332B]" : "text-[#F2B84B]"}`}>{kicker}</p>
      <h2 className="text-[32px] leading-[1.05] font-extrabold tracking-tight lg:text-[56px]">{children}</h2>
    </div>
  )
}

export default function NatalPage() {
  return (
    <>
      <LandingNav />

      <section className="mx-auto max-w-[1440px] px-4 pt-2 lg:px-10">
        <div className="relative overflow-hidden rounded-[2rem] bg-[radial-gradient(130%_130%_at_75%_45%,#1E6B47,#0B2F1F_75%)] text-[#FCF5EB] lg:rounded-[3.5rem]">
          <Snow flakes={110} />
          <Lights />
          <Fir color="#0A2A1B" className="-bottom-4 -left-8 h-[150px] lg:h-[230px]" />
          <Fir color="#0C3523" className="bottom-0 left-12 h-[110px] lg:left-20 lg:h-[160px]" />
          <Fir color="#0A2A1B" className="-bottom-4 -right-2 h-[150px] lg:right-6 lg:h-[230px]" />
          <Fir color="#0C3523" className="right-24 bottom-0 h-[100px] lg:right-56 lg:h-[140px]" />
          <Sparkle className="top-20 left-24 size-4 text-[#F2B84B]" />
          <Sparkle className="top-22 left-[47%] size-4 text-[#F2B84B] max-lg:hidden" />
          <Sparkle className="top-[55%] right-24 size-6 text-[#F2B84B] max-lg:hidden" />
          <div className="relative grid items-center gap-7 px-6 pt-12 pb-6 lg:min-h-[744px] lg:grid-cols-[minmax(0,540px)_minmax(0,1fr)] lg:px-18 lg:py-18">
            <div className="grid justify-items-start gap-4.5 lg:gap-7">
              <p className="rounded-full bg-[#D7332B] px-4 py-2 text-[13px] font-extrabold tracking-wide uppercase lg:text-[15px]">
                Cartão de Natal
              </p>
              <h1 className="text-[44px] leading-[1.02] font-extrabold tracking-tight lg:text-[84px]">{TITLE}</h1>
              <p className="text-[17px] leading-[1.4] font-medium text-[#FCF5EB]/85 lg:text-[22px]">
                Junte as figurinhas com som de vocês, escreva a sua mensagem de feliz Natal e mande o link. A pessoa abre
                o cartão, ouve tudo e leva as figurinhas para o WhatsApp.
              </p>
              <Cta className="max-lg:w-full" />
              <p className="text-sm leading-[1.4] font-medium text-[#FCF5EB]/65 lg:text-base">
                A partir de R$ 24,90 no Pix. Dá para começar sem cadastro.
              </p>
            </div>
            <HeroArt />
          </div>
        </div>
      </section>

      <div aria-hidden="true" className="relative h-[22px] bg-[#D7332B]">
        <span className="absolute inset-x-0 top-2.5 h-0.5 bg-[repeating-linear-gradient(90deg,#fff_0_12px,transparent_12px_21px)]" />
      </div>

      <section id="como-funciona" className="mx-auto grid max-w-[1440px] scroll-mt-24 gap-8 px-5 pt-16 pb-6 lg:gap-12 lg:px-20 lg:pt-30 lg:pb-10">
        <div className="relative">
          <Holly className="ml-auto h-9 lg:absolute lg:-top-4 lg:right-0 lg:h-16" />
          <Heading kicker="Como funciona" tone="cream">
            Três passos e o cartão está no ar
          </Heading>
        </div>
        <ol className="grid gap-4 lg:grid-cols-3 lg:items-start lg:gap-6">
          {STEPS.map(([Icon, title, text], index) => (
            <li key={title} className="grid gap-4.5 rounded-[2.25rem] bg-white p-6 lg:p-9">
              <div className="flex items-center justify-between">
                <span className="grid size-13 place-items-center rounded-full bg-[#E6FFDA] text-[#103928] lg:size-16">
                  <Icon aria-hidden="true" className="size-6 lg:size-7" />
                </span>
                <span className="text-xl font-extrabold text-[#8A939C]">0{index + 1}</span>
              </div>
              <h3 className="text-[22px] leading-[1.1] font-extrabold lg:text-[28px]">{title}</h3>
              <p className="leading-[1.4] text-[#4A5560] lg:text-lg">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="exemplos" className="mx-auto max-w-[1440px] scroll-mt-24 px-4 py-6 lg:p-10">
        <div className="relative grid gap-8 overflow-hidden rounded-[2rem] bg-[#A8211B] px-4 pt-12 pb-4 text-[#FCF5EB] lg:gap-14 lg:rounded-[3.5rem] lg:px-20 lg:pt-24 lg:pb-20">
          <Snow flakes={60} bokeh={8} />
          <Sparkle className="top-16 right-20 size-10 text-[#F2B84B] max-lg:hidden" />
          <Sparkle className="top-28 right-48 size-4 text-white max-lg:hidden" />
          <div className="relative grid gap-3.5 max-lg:px-2">
            <Heading kicker="Exemplos" tone="dark">
              Três cartões para se inspirar
            </Heading>
            <p className="text-[#FCF5EB]/80 lg:text-xl">Cada um com o seu jeito. Escolha um e monte o seu.</p>
          </div>
          <ul className="relative grid gap-4 lg:grid-cols-3 lg:gap-6">
            {EXAMPLES.map((example) => (
              <li key={example.title} className="grid content-start gap-4.5 rounded-[2rem] bg-[#FCF5EB] p-5 text-[#111B21] lg:p-7">
                <ExampleArt {...example.art} />
                <h3 className="text-2xl leading-[1.2] font-extrabold lg:text-[26px]">{example.title}</h3>
                <p className="leading-[1.4] text-[#4A5560] lg:min-h-12 lg:text-[17px]">{example.text}</p>
                <Link
                  href="/natal/montar"
                  className="inline-flex h-12 items-center justify-center gap-1.5 rounded-full border border-[#111B21] bg-white font-bold"
                >
                  <MailOpen aria-hidden="true" className="size-4" />
                  Montar um assim
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="ideias" className="mx-auto max-w-[1440px] scroll-mt-24 px-4 lg:px-10 lg:pb-10">
        <div className="relative grid items-center gap-8 overflow-hidden rounded-[2rem] bg-[#14573A] px-4 pt-16 pb-4 text-[#FCF5EB] lg:grid-cols-2 lg:gap-20 lg:rounded-[3.5rem] lg:px-20 lg:py-24">
          <Snow flakes={60} bokeh={8} />
          <Lights />
          <Sparkle className="top-22 left-[45%] size-5 text-[#F2B84B] max-lg:hidden" />
          <div className="relative grid gap-4 max-lg:px-2">
            <Heading kicker="Ideias de figurinha" tone="dark">
              Ideias para o seu cartão de Natal
            </Heading>
            <p className="leading-[1.4] font-medium text-[#FCF5EB]/80 lg:text-xl">
              Quase todo cartão bom começa com um som que só vocês entendem. Se faltar, pegue uma pronta nas{" "}
              <Link href={categoryPath("natal-acervo")} className="font-bold text-white underline underline-offset-4">
                figurinhas de Natal com som
              </Link>
              .
            </p>
          </div>
          <ul className="relative grid gap-3">
            {IDEAS.map((idea) => (
              <li key={idea} className="flex min-h-16 items-center gap-3 rounded-full bg-white px-2.5 py-2 text-[15px] font-bold text-[#111B21] lg:text-[17px]">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#25D366] text-[#103928]">
                  <Volume2 aria-hidden="true" className="size-5" />
                </span>
                {idea}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="mensagens" className="mx-auto grid max-w-[1440px] scroll-mt-24 gap-8 px-5 pt-16 lg:gap-12 lg:px-20 lg:pt-20">
        <div className="grid gap-3.5">
          <Heading kicker="O que escrever" tone="cream">
            Mensagens de Natal para o cartão
          </Heading>
          <p className="leading-[1.4] text-[#4A5560] lg:text-xl">Copie uma destas frases ou mude do seu jeito.</p>
        </div>
        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          {MESSAGES.map(([title, text]) => (
            <li key={title} className="grid content-start gap-2.5 rounded-[2rem] bg-white p-6 lg:p-9">
              <h3 className="text-lg font-extrabold lg:text-[22px]">{title}</h3>
              <p className="leading-[1.4] text-[#4A5560] lg:text-[17px]">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section id="perguntas" className="mx-auto grid max-w-[1440px] scroll-mt-24 gap-8 px-5 py-16 lg:gap-12 lg:px-20 lg:pt-20 lg:pb-30">
        <Heading kicker="Perguntas frequentes" tone="cream">
          O que quase todo mundo pergunta
        </Heading>
        <dl className="grid gap-4 lg:grid-cols-2 lg:gap-6">
          {FAQ.map(([question, answer]) => (
            <div key={question} className="grid content-start gap-2.5 rounded-[2rem] bg-white p-6 lg:p-9">
              <dt className="text-lg font-extrabold lg:text-[22px]">{question}</dt>
              <dd className="leading-[1.4] text-[#4A5560] lg:text-[17px]">{answer}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="relative overflow-hidden bg-[#0B2A1C] text-[#FCF5EB]">
        <Snow flakes={80} bokeh={10} />
        <Lights />
        <Fir color="#0F3A27" className="right-14 bottom-0 h-40 lg:right-40 lg:h-60" />
        <Fir color="#124731" className="right-0 bottom-0 h-24 lg:right-6 lg:h-36" />
        <div className="relative mx-auto grid max-w-[1440px] gap-10 px-5 pt-20 pb-28 lg:gap-14 lg:px-20 lg:pt-30 lg:pb-12">
          <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,680px)_1fr] lg:gap-20">
            <h2 className="text-4xl leading-[1.02] font-extrabold tracking-tight lg:text-[72px]">
              Seu cartão fica pronto em 3 minutos.
            </h2>
            <div>
              <Cta className="max-lg:w-full" />
            </div>
          </div>
          <footer className="grid gap-4 pt-6">
            <p className="flex items-center gap-2.5 text-xl font-bold tracking-tight">
              <Logo className="size-9" />
              <span>
                Figurinhas <span className="text-[#25D366]">com áudio</span>
              </span>
            </p>
            <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium">
              {LEGAL.map(([href, label]) => (
                <Link key={href} href={href} className="underline-offset-4 hover:underline">
                  {label}
                </Link>
              ))}
            </nav>
            <p className="max-w-3xl text-sm leading-[1.4] text-[#FCF5EB]/60">
              Figurinhas com áudio é um projeto independente. Não é afiliado, patrocinado nem endossado pelo WhatsApp ou
              pela Meta. WhatsApp é marca registrada da WhatsApp LLC.
            </p>
          </footer>
        </div>
      </section>
    </>
  )
}
