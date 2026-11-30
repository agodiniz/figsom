"use client"

import { Coffee } from "lucide-react"
import { DonationDialog } from "@/components/donate/donation-dialog"
import { COFFEE_COUNTS, COFFEE_PRICE } from "@/lib/donation"
import { formatBRL } from "@/lib/format"

const COSTS = ["Servidor do bot que manda a figurinha com som", "Espaço da galeria", "Zero anúncio, zero cadastro"]

export function SupportSection() {
  return (
    <section
      className="mt-16 grid gap-8 overflow-hidden rounded-[2rem] bg-[#103928] px-6 py-10 text-white sm:px-10 lg:grid-cols-[1.2fr_1fr] lg:items-center"
      aria-labelledby="apoie-titulo"
    >
      <div>
        <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold text-[#25D366]">
          <Coffee className="size-4" aria-hidden="true" />
          Pague um café
        </p>
        <h2 id="apoie-titulo" className="mt-4 text-3xl leading-tight font-bold tracking-tight sm:text-4xl">
          Grátis pra você,
          <br />
          mantido no café.
        </h2>
        <p className="mt-4 max-w-md leading-relaxed text-white/75">
          Ninguém paga para usar. Se uma figurinha arrancou risada do grupo, um café ajuda a manter tudo no ar.
        </p>
        <ul className="mt-5 grid gap-2 text-sm text-white/85">
          {COSTS.map((item) => (
            <li key={item} className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-[#25D366]" aria-hidden="true" />
              {item}
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-[1.75rem] bg-white p-5 text-[#111B21] sm:p-6">
        <p className="text-center font-semibold">Quantos cafés?</p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {COFFEE_COUNTS.map((count) => (
            <DonationDialog key={count} coffees={count}>
              <button
                type="button"
                className="flex flex-col items-center gap-1 rounded-3xl border-2 border-[#111B21]/10 px-2 py-4 transition-colors hover:border-[#25D366] hover:bg-[#E6FFDA]"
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
            className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#25D366] font-semibold text-[#111B21] hover:bg-[#1ebe5d]"
          >
            <Coffee className="size-5" aria-hidden="true" />
            Pagar um café com Pix
          </button>
        </DonationDialog>
        <p className="mt-3 text-center text-xs text-[#111B21]/60">Pix direto, sem cadastro. Você escolhe o valor.</p>
      </div>
    </section>
  )
}
