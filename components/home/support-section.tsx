"use client"

import { AnimatedIcon } from "@/components/icons/animated-icon"
import { CoffeeIcon } from "@/components/icons/coffee"
import { ChevronRightIcon } from "@/components/icons/chevron-right"
import { DonationDialog } from "@/components/donate/donation-dialog"
import { COFFEE_COUNTS, COFFEE_PRICE } from "@/lib/donation"
import { formatBRL } from "@/lib/format"

const COSTS = ["Servidor do bot que manda a figurinha com som", "Espaço da galeria", "Zero anúncio, zero cadastro"]

/** Faixa verde-clara de ponta a ponta que fecha a home, com os cantos arredondados sobre o rodapé. */
export function SupportSection() {
  return (
    <section className="mt-20 ml-[calc(50%-50vw)] w-screen bg-[#E6FFDA]" aria-labelledby="apoie-titulo">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:py-20 lg:grid-cols-[1.2fr_1fr] lg:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-sm font-semibold text-[#103928]">
            <AnimatedIcon icon={CoffeeIcon} size={16} />
            Pague um café
          </div>
          <h2 id="apoie-titulo" className="mt-5 text-4xl leading-[1.05] font-bold tracking-tight text-[#111B21] sm:text-5xl">
            Grátis pra você,
            <br />
            mantido no café.
          </h2>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-[#111B21]/75">
            Ninguém paga para usar. Se uma figurinha arrancou risada do grupo, um café ajuda a manter tudo no ar.
          </p>
          <ul className="mt-6 grid gap-2.5 text-[#111B21]/85">
            {COSTS.map((item) => (
              <li key={item} className="flex items-center gap-2.5">
                <span className="size-2 rounded-full bg-[#25D366]" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-[2rem] bg-white p-6 text-[#111B21] shadow-[0_24px_48px_-32px_rgba(16,57,40,0.45)] sm:p-8">
          <p className="text-center text-lg font-bold">Quantos cafés?</p>
          <div className="mt-5 grid grid-cols-3 gap-2.5">
            {COFFEE_COUNTS.map((count) => (
              <DonationDialog key={count} coffees={count}>
                <button
                  type="button"
                  className="flex flex-col items-center gap-1 rounded-3xl border border-[#111B21]/15 px-2 py-4 transition-colors hover:border-[#25D366] hover:bg-[#E6FFDA]"
                >
                  <span className="text-2xl" aria-hidden="true">
                    ☕
                  </span>
                  <span className="text-sm font-semibold">
                    {count} {count === 1 ? "café" : "cafés"}
                  </span>
                  <span className="text-xs text-[#111B21]/60">{formatBRL(count * COFFEE_PRICE)}</span>
                </button>
              </DonationDialog>
            ))}
          </div>
          <DonationDialog coffees={3}>
            <button
              type="button"
              className="mt-5 inline-flex h-12 w-full items-center justify-center gap-1.5 rounded-full bg-[#25D366] font-semibold text-[#111B21] transition-colors hover:bg-[#1ebe5d]"
            >
              Pagar um café com Pix
              <AnimatedIcon icon={ChevronRightIcon} />
            </button>
          </DonationDialog>
          <p className="mt-3 text-center text-xs text-[#111B21]/60">Pix direto, sem cadastro. Você escolhe o valor.</p>
        </div>
      </div>
    </section>
  )
}
