import Link from "next/link"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { ChevronRightIcon } from "@/components/icons/chevron-right"
import { DollarSignIcon } from "@/components/icons/custom"
import { PlanPerks } from "@/components/plan/plan-perks"
import { formatBRL } from "@/lib/format"
import { freeRuleLabel } from "@/lib/free-quota"
import { PLAN_LABEL, PLAN_NAME, PLAN_OPTIONS, planHref } from "@/lib/plan-options"
import { publicConfig } from "@/lib/public-config"

/** Apresenta o Plano Ilimitado na home: o que vem grátis, o que o plano dá e quanto custa. */
export async function CreditsSection() {
  const { envios, links, planos } = await publicConfig()

  return (
    <section className="mt-16 mb-12 sm:mb-16" aria-labelledby="plano-titulo">
      <div className="grid gap-8 overflow-hidden rounded-[2rem] bg-[#103928] p-6 text-white sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold text-[#25D366]">
            <AnimatedIcon icon={DollarSignIcon} size={16} />
            {PLAN_NAME}
          </div>
          <h2 id="plano-titulo" className="mt-4 text-3xl leading-tight font-bold tracking-tight sm:text-4xl">
            Figurinha com som
            <br />
            direto no seu WhatsApp
          </h2>
          <p className="mt-4 max-w-lg leading-relaxed text-white/75">
            Criar e usar o feed é grátis. Pelo nosso número, são {freeRuleLabel(envios)}. Quer mandar mais, receber
            pacotes e ficar sem anúncios? Assine o {PLAN_NAME}, no Pix, sem renovação automática.
          </p>
          <Link
            href={planHref("perfil")}
            className="mt-6 inline-flex h-12 items-center gap-1.5 rounded-full bg-[#25D366] px-6 text-base font-semibold text-[#111B21] transition-colors hover:bg-[#1ebe5d]"
          >
            Ver o plano
            <AnimatedIcon icon={ChevronRightIcon} size={18} />
          </Link>
        </div>

        <div className="grid gap-4">
          <dl className="grid gap-2 rounded-[1.5rem] bg-white p-5 text-[#111B21]">
            {PLAN_OPTIONS.map((option) => (
              <div key={option} className="flex items-baseline justify-between gap-3">
                <dt className="text-sm text-[#111B21]/70">
                  {PLAN_LABEL[option]} · {planos[option].dias} dias
                </dt>
                <dd className="text-xl font-bold tabular-nums">{formatBRL(planos[option].valor / 100)}</dd>
              </div>
            ))}
          </dl>
          <PlanPerks envios={envios.plano} links={links.plano} tone="dark" />
        </div>
      </div>
    </section>
  )
}
