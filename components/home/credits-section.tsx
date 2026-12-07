import Link from "next/link"
import { CreditPerks } from "@/components/credits/credit-store"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { ChevronRightIcon } from "@/components/icons/chevron-right"
import { DollarSignIcon } from "@/components/icons/custom"
import { creditsHref } from "@/lib/bot-attribution"
import { CREDIT_PACKAGES, pricePerCredit } from "@/lib/credit-packages"
import { formatBRL } from "@/lib/format"
import { ACCOUNT_EXTRA_PER_DAY, ACCOUNT_FREE_PER_DAY, ACCOUNT_UNLOCKS_FREE, freeStickersLabel, GUEST_FREE_PER_DAY } from "@/lib/free-quota"

/** Apresenta os créditos na home: o que são, quanto custam e o que vem grátis. */
export function CreditsSection() {
  const cheapest = Math.min(...CREDIT_PACKAGES.map(pricePerCredit))
  const smallest = CREDIT_PACKAGES[0]

  return (
    <section className="mt-16 mb-12 sm:mb-16" aria-labelledby="creditos-titulo">
      <div className="grid gap-8 overflow-hidden rounded-[2rem] bg-[#103928] p-6 text-white sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold text-[#25D366]">
            <AnimatedIcon icon={DollarSignIcon} size={16} />
            Créditos
          </div>
          <h2 id="creditos-titulo" className="mt-4 text-3xl leading-tight font-bold tracking-tight sm:text-4xl">
            Figurinha com som
            <br />
            direto no seu WhatsApp
          </h2>
          <p className="mt-4 max-w-lg leading-relaxed text-white/75">
            Todo dia, nosso número manda figurinhas com som grátis, com o nosso selo no canto:{" "}
            {ACCOUNT_UNLOCKS_FREE
              ? `${freeStickersLabel(GUEST_FREE_PER_DAY)} sem conta e ${ACCOUNT_FREE_PER_DAY} com conta.`
              : `${freeStickersLabel()} para cada WhatsApp.`}{" "}
            Com
            créditos, toda figurinha sai <strong className="font-semibold text-white">sem selo</strong> e cada uma usa 1
            crédito. Compre no Pix, sem assinatura.
          </p>
          {ACCOUNT_UNLOCKS_FREE ? (
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-white/65">
              Crie sua conta, confirme o Zap e ganhe {ACCOUNT_FREE_PER_DAY} grátis por dia
              {ACCOUNT_EXTRA_PER_DAY > 0 ? ". Convide amigos e ganhe mais ainda." : "."}
            </p>
          ) : null}
          <Link
            href={creditsHref("home")}
            className="mt-6 inline-flex h-12 items-center gap-1.5 rounded-full bg-[#25D366] px-6 text-base font-semibold text-[#111B21] transition-colors hover:bg-[#1ebe5d]"
          >
            Ver créditos
            <AnimatedIcon icon={ChevronRightIcon} size={18} />
          </Link>
        </div>

        <div className="grid gap-4">
          <div className="flex items-center gap-4 rounded-[1.5rem] bg-white p-5 text-[#111B21]">
            <span className="grid size-14 shrink-0 place-items-center rounded-full bg-[#E6FFDA] text-[#008069]" aria-hidden="true">
              <AnimatedIcon icon={DollarSignIcon} size={28} />
            </span>
            <div>
              <p className="text-sm text-[#111B21]/60">A partir de</p>
              <p className="text-2xl font-bold">
                {formatBRL(cheapest)} <span className="text-base font-semibold text-[#111B21]/60">por figurinha</span>
              </p>
              <p className="text-sm text-[#111B21]/60">
                ou {smallest.credits} créditos por {formatBRL(smallest.amountCents / 100)}
              </p>
            </div>
          </div>
          <CreditPerks tone="dark" />
        </div>
      </div>
    </section>
  )
}
