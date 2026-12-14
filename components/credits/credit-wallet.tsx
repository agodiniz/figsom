import Link from "next/link"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { DollarSignIcon, WalletIcon } from "@/components/icons/custom"
import type { FreeToday } from "@/lib/credits"
import type { PlanStatus } from "@/lib/plan"
import { PLAN_LABEL, PLAN_NAME, planHref } from "@/lib/plan-options"
import { cn } from "@/lib/utils"

/**
 * A carteira: o plano (ou o convite para assinar), o saldo de créditos antigos e de convites, e os envios de hoje.
 * `plan` null: não deu para ler.
 */
export function CreditWallet({
  balance,
  free,
  plan,
  className,
}: {
  balance: number | null
  free: FreeToday | null
  plan: PlanStatus | null
  className?: string
}) {
  const active = Boolean(plan?.active && plan.until)
  return (
    <section aria-label="Sua carteira" className={cn("rounded-[1.75rem] bg-[#103928] p-5 text-white sm:p-6", className)}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-medium text-white/75">
          <AnimatedIcon icon={WalletIcon} size={18} />
          Sua carteira
        </div>
        <Link
          href={planHref("perfil")}
          className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#25D366] px-4 text-sm font-bold text-[#103928] outline-none transition-colors hover:bg-[#1ebe5d] focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
        >
          <AnimatedIcon icon={DollarSignIcon} size={16} />
          {active ? "Renovar" : "Assinar"}
        </Link>
      </div>

      {plan?.supporter ? (
        <p data-testid="supporter-badge" className="mt-3 inline-flex rounded-full bg-white/12 px-3 py-1 text-xs font-bold">
          ★ Apoiador desde o início
        </p>
      ) : null}

      <p className="mt-4 text-2xl leading-tight font-bold" data-testid="wallet-plan">
        {plan === null ? "Não deu para ver o plano agora" : active ? `${PLAN_NAME} ativo` : "Conta grátis"}
      </p>
      {active && plan?.until ? (
        <p className="mt-1 text-sm text-white/70">
          {plan.option ? `${PLAN_LABEL[plan.option]}, ` : ""}até{" "}
          {new Date(plan.until).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}. Não renova sozinho.
        </p>
      ) : null}

      {balance !== null && balance > 0 ? (
        <div className="mt-4 rounded-2xl bg-white/8 px-3 py-2.5">
          <p className="text-sm font-semibold">
            <span className="text-2xl font-bold tabular-nums">{balance}</span> {balance === 1 ? "crédito" : "créditos"}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-white/70">
            Seus créditos não vencem.{" "}
            {active
              ? "Enquanto o plano vale, eles ficam guardados."
              : "Cada envio pelo bot usa 1 crédito; quando acabarem, voltam os envios grátis do dia."}
          </p>
        </div>
      ) : null}

      <FreeLine free={free} balance={balance} active={active} />
    </section>
  )
}

/** Envios de hoje. Com saldo e sem plano, o bot gasta crédito e não mexe nos grátis (bot/src/credits.ts). */
function FreeLine({ free, balance, active }: { free: FreeToday | null; balance: number | null; active: boolean }) {
  if (!active && balance !== null && balance > 0) return null
  if (free === null) return <p className="mt-3 text-sm text-white/70">Não deu para ver os envios de hoje agora.</p>
  if (free.perDay <= 0) return null
  // Com o plano, o teto de uso justo só aparece quando é atingido, e sem número.
  if (active) {
    return (
      <p className="mt-3 rounded-2xl bg-white/8 px-3 py-2.5 text-sm font-semibold">
        {free.left === 0 ? "Você chegou ao uso justo de hoje. Amanhã libera de novo." : "Envios ilimitados"}
      </p>
    )
  }
  return (
    <>
      <p className="mt-3 rounded-2xl bg-white/8 px-3 py-2.5 text-sm font-semibold">
        {free.left === 0 ? "Os envios de hoje acabaram" : `${free.left} de ${free.perDay} grátis hoje`}
        <span className="ml-2 text-xs font-normal text-white/55">vira à meia-noite</span>
      </p>
      {!free.verified && free.unlock > 0 ? (
        <p className="mt-2 text-xs text-white/60">
          Sem o WhatsApp confirmado, são {free.perDay} por dia. Confirme o seu e tenha {free.perDay + free.unlock}.
        </p>
      ) : null}
    </>
  )
}
