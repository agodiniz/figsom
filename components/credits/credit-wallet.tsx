import Link from "next/link"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { DollarSignIcon, WalletIcon } from "@/components/icons/custom"
import { cn } from "@/lib/utils"

function hint(balance: number | null) {
  if (balance === null) return "Não deu para carregar o saldo agora. Atualize a página."
  if (balance <= 0) return "Sem créditos por enquanto. Cada crédito vira 1 figurinha com som no WhatsApp."
  if (balance === 1) return "Dá para 1 figurinha com som pelo WhatsApp."
  return `Dá para ${balance} figurinhas com som pelo WhatsApp.`
}

/**
 * Saldo de créditos. Com `buy`, leva para a compra; na própria página de compra, fica só o saldo.
 * `statement` mostra o link do extrato (fora da própria página do extrato).
 */
export function CreditWallet({
  balance,
  buy = false,
  statement = true,
  className,
}: {
  balance: number | null
  buy?: boolean
  statement?: boolean
  className?: string
}) {
  const empty = balance !== null && balance <= 0
  return (
    <section
      aria-label="Seus créditos"
      className={cn("rounded-[1.75rem] bg-[#103928] p-5 text-white sm:p-6", className)}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-medium text-white/75">
          <AnimatedIcon icon={WalletIcon} size={18} />
          Sua carteira
        </div>
        {buy ? (
          <Link
            href="/creditos"
            className={cn(
              "inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-bold outline-none transition-colors focus-visible:ring-4 focus-visible:ring-[#25D366]/50",
              empty ? "bg-[#25D366] text-[#103928] hover:bg-[#1ebe5d]" : "bg-white/12 text-white hover:bg-white/20",
            )}
          >
            <AnimatedIcon icon={DollarSignIcon} size={16} />
            {empty ? "Comprar créditos" : "Comprar mais"}
          </Link>
        ) : null}
      </div>

      <div className="mt-4 flex items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[#25D366] text-[#103928]" aria-hidden="true">
          <AnimatedIcon icon={DollarSignIcon} size={26} autoplay />
        </span>
        <p className="flex items-baseline gap-2">
          <span className="text-4xl leading-none font-bold tabular-nums">{balance === null ? "—" : balance}</span>
          <span className="text-base font-semibold text-white/80">{balance === 1 ? "crédito" : "créditos"}</span>
        </p>
      </div>

      <p className="mt-3 text-sm leading-relaxed text-white/70">{hint(balance)}</p>
      {statement ? (
        <Link
          href="/creditos/extrato"
          className="mt-3 inline-flex h-10 items-center rounded-full text-sm font-semibold text-[#25D366] underline-offset-4 outline-none hover:underline focus-visible:underline"
        >
          Ver extrato
        </Link>
      ) : null}
    </section>
  )
}
