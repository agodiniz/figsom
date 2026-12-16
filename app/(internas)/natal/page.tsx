import type { Metadata } from "next"
import Link from "next/link"
import { EnvelopeArt } from "@/components/natal/envelope"
import type { Envelope } from "@/lib/card-rules"

const TITLE = "Dê um cartão de Natal que fala."
const DESCRIPTION =
  "Junte as figurinhas com som de vocês, escreva uma dedicatória e mande o link. A pessoa abre o envelope, ouve tudo e leva as figurinhas para o WhatsApp."

export const metadata: Metadata = {
  title: "Cartão de Natal com figurinhas que falam · Figurinhas com áudio",
  description: DESCRIPTION,
  alternates: { canonical: "/natal" },
  openGraph: { title: TITLE, description: DESCRIPTION },
}

const STEPS = [
  ["Escolha as figurinhas", "Cole o link de um Reels ou TikTok de vocês, suba um vídeo da galeria ou pegue do acervo."],
  ["Escreva a mensagem", "O nome da pessoa, uma dedicatória e o envelope."],
  ["Mande o link", "Ela abre o cartão e leva as figurinhas para o WhatsApp."],
] as const

const EXAMPLES: { envelope: Envelope; to: string; title: string; text: string }[] = [
  { envelope: "vermelho", to: "Para o Caio, de Marina", title: "Para o namorado", text: "A risada, o “te amo” e o áudio da viagem." },
  { envelope: "verde", to: "Para a Bia, de Rafa", title: "Para o amigo secreto", text: "O bordão do grupo, o “sextou” e o brinde." },
  { envelope: "dourado", to: "Para a Vó Lúcia, de Tiago", title: "Para a família", text: "O “bom dia” da mãe e o tio do pavê." },
]

const IDEAS = [
  "A risada mais escandalosa dele",
  "O “bom dia” da sua mãe no grupo",
  "Aquele áudio da viagem",
  "O bordão do amigo secreto",
  "O seu cachorro latindo “feliz Natal”",
]

const FAQ = [
  ["Quanto custa?", "A partir de R$ 24,90, pagamento único no Pix."],
  ["O que eu ganho além do cartão?", "30 dias do Plano Ilimitado: envio sem limite, todos os pacotes e sem anúncios."],
  ["Quem vê as figurinhas?", "As que você cria no cartão são privadas: não aparecem no feed, no perfil nem no Google."],
  ["A pessoa precisa pagar ou instalar algo?", "Não. Ela abre o link e, se quiser, recebe as figurinhas no WhatsApp de graça."],
  ["Até quando o cartão fica no ar?", "Enquanto o Figurinhas com Áudio estiver no ar. As figurinhas que a pessoa pegar ficam no WhatsApp dela."],
  ["E se der problema?", "Devolvemos o Pix. Fale com a gente pelo WhatsApp."],
] as const

function Cta() {
  return (
    <Link
      href="/natal/montar"
      className="inline-flex h-14 items-center justify-center rounded-full bg-[#25D366] px-8 text-base font-extrabold text-[#103928]"
    >
      Montar meu cartão
    </Link>
  )
}

export default function NatalPage() {
  return (
    <div className="grid gap-14 py-6">
      <section className="grid items-center gap-8 rounded-[2rem] bg-[#103928] p-6 text-[#FCF5EB] sm:p-10 lg:grid-cols-2">
        <div>
          <p className="inline-block rounded-full bg-[#C62F27] px-3 py-1 text-xs font-extrabold tracking-wide uppercase">
            Cartão de Natal
          </p>
          <h1 className="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl">{TITLE}</h1>
          <p className="mt-4 max-w-md opacity-85">{DESCRIPTION}</p>
          <div className="mt-6">
            <Cta />
          </div>
          <p className="mt-3 max-w-md text-sm opacity-70">
            A partir de R$ 24,90 no Pix, com figurinhas dos vídeos de vocês e 30 dias de Plano Ilimitado.
          </p>
        </div>
        <EnvelopeArt envelope="vermelho" label="Para a Marina, de Tiago" className="max-w-md justify-self-center" />
      </section>

      <section>
        <h2 className="text-3xl font-extrabold tracking-tight">Três passos e o cartão está no ar</h2>
        <ol className="mt-5 grid gap-3 sm:grid-cols-3">
          {STEPS.map(([title, text], index) => (
            <li key={title} className="rounded-[1.5rem] bg-white p-5">
              <span className="text-sm font-extrabold text-[#008069]">0{index + 1}</span>
              <h3 className="mt-2 font-extrabold">{title}</h3>
              <p className="mt-1 text-sm text-[#111B21]/65">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="rounded-[2rem] bg-[#A92620] p-6 text-[#FCF5EB] sm:p-10">
        <h2 className="text-3xl font-extrabold tracking-tight">Três ideias de cartão</h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-3">
          {EXAMPLES.map((example) => (
            <li key={example.title} className="rounded-[1.5rem] bg-[#FCF5EB] p-4 text-[#111B21]">
              <EnvelopeArt envelope={example.envelope} label={example.to} />
              <h3 className="mt-3 font-extrabold">{example.title}</h3>
              <p className="text-sm text-[#111B21]/65">{example.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="grid gap-6 rounded-[2rem] bg-[#155437] p-6 text-[#FCF5EB] sm:p-10 lg:grid-cols-2">
        <div>
          <h2 className="text-3xl font-extrabold tracking-tight">Sem ideia do que colocar?</h2>
          <p className="mt-3 opacity-80">Quase todo cartão bom começa com um som que só vocês entendem.</p>
        </div>
        <ul className="grid gap-2">
          {IDEAS.map((idea) => (
            <li key={idea} className="rounded-full bg-white px-5 py-3 text-sm font-bold text-[#111B21]">
              {idea}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="text-3xl font-extrabold tracking-tight">O que quase todo mundo pergunta</h2>
        <dl className="mt-5 grid gap-3 sm:grid-cols-2">
          {FAQ.map(([question, answer]) => (
            <div key={question} className="rounded-[1.5rem] bg-white p-5">
              <dt className="font-extrabold">{question}</dt>
              <dd className="mt-1 text-sm text-[#111B21]/65">{answer}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="flex flex-col items-start gap-5 rounded-[2rem] bg-[#103928] p-6 text-[#FCF5EB] sm:p-10">
        <h2 className="max-w-md text-3xl font-extrabold tracking-tight">Seu cartão fica pronto em poucos minutos.</h2>
        <Cta />
      </section>
    </div>
  )
}
