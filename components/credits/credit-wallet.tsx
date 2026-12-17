import Link from "next/link"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { DollarSignIcon, WalletIcon } from "@/components/icons/custom"
import { creditsHref } from "@/lib/bot-attribution"
import type { FreeToday } from "@/lib/credits"
import { cn } from "@/lib/utils"

function hint(balance: number | null) {
  if (balance === null) return "Não deu para carregar o saldo agora. Atualize a página."
  if (balance <= 0) return "Sem créditos por enquanto. Cada crédito vira 1 figurinha com som no WhatsApp, sem marca d'água."
  if (balance === 1) return "Dá para 1 figurinha com som pelo WhatsApp, sem marca d'água."
  return `Dá para ${balance} figurinhas com som pelo WhatsApp, sem marca d'água.`
}

/**
 * Saldo de créditos. Com `buy`, leva para a compra; na própria página de compra, fica só o saldo.
 * `statement` mostra o link do extrato (fora da própria página do extrato).
 * `free` mostra quantas figurinhas grátis do dia ainda sobram (null: não deu para ler).
 */
export function CreditWallet({
  balance,
  buy = false,
  statement = true,
  free,
  className,
}: {
  balance: number | null
  free?: FreeToday | null
  buy?: boolean
  statement?: boolean
  className?: string
}) {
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
            href={creditsHref("carteira")}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#25D366] px-4 text-sm font-bold text-[#103928] outline-none transition-colors hover:bg-[#1ebe5d] focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
          >
            <AnimatedIcon icon={DollarSignIcon} size={16} />
            {balance !== null && balance <= 0 ? "Comprar créditos" : "Comprar mais"}
          </Link>
        ) : null}
      </div>

      <div className="mt-4 flex items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-white/12 text-white" aria-hidden="true">
          <AnimatedIcon icon={DollarSignIcon} size={26} autoplay />
        </span>
        <p className="flex items-baseline gap-2">
          <span className="text-4xl leading-none font-bold tabular-nums">{balance === null ? "—" : balance}</span>
          <span className="text-base font-semibold text-white/80">{balance === 1 ? "crédito" : "créditos"}</span>
        </p>
      </div>

      <p className="mt-3 text-sm leading-relaxed text-white/70">{hint(balance)}</p>
      {free !== undefined ? <FreeLine free={free} balance={balance} /> : null}
      {statement ? (
        <Link
          href="/carteira"
          className="mt-3 inline-flex h-10 items-center rounded-full text-sm font-semibold text-[#25D366] underline-offset-4 outline-none hover:underline focus-visible:underline"
        >
          Ver extrato
        </Link>
      ) : null}
    </section>
  )
}

/**
 * Grátis do dia: uma bolinha por figurinha, cheia enquanto ainda dá para usar. Com saldo, o bot gasta crédito
 * (sem selo) e não mexe nas grátis, que voltam quando o saldo acaba (bot/src/credits.ts).
 */
function FreeLine({ free, balance }: { free: FreeToday | null; balance: number | null }) {
  if (balance !== null && balance > 0) {
    return (
      <p className="mt-3 rounded-2xl bg-white/8 px-3 py-2.5 text-sm leading-relaxed text-white/80">
        Enquanto você tem créditos, cada figurinha usa 1 crédito e sai sem marca d&apos;água. Os envios grátis do dia voltam, com
        marca, quando o saldo acaba.
      </p>
    )
  }
  if (free === null) {
    return <p className="mt-3 text-sm text-white/70">Não deu para ver suas grátis de hoje agora.</p>
  }
  if (free.perDay <= 0) {
    // Sem o WhatsApp confirmado não há envio (o bot trata como sem conta): o que a confirmação libera.
    if (free.verified || free.unlock <= 0) return null
    return (
      <p className="mt-3 rounded-2xl bg-white/8 px-3 py-2.5 text-sm leading-relaxed text-white/80">
        Confirme seu WhatsApp para enviar: são {free.unlock === 1 ? "1 envio grátis" : `${free.unlock} envios grátis`} por
        dia, com marca d&apos;água.
      </p>
    )
  }
  const label =
    free.left === 0
      ? "As grátis de hoje acabaram"
      : `${free.left} de ${free.perDay} grátis hoje`
  return (
    <>
      <div className="mt-3 flex items-center gap-3 rounded-2xl bg-white/8 px-3 py-2.5">
        <span className="flex shrink-0 flex-wrap gap-1" aria-hidden="true">
          {Array.from({ length: free.perDay }, (_, index) => (
            <span
              key={index}
              className={cn("size-2.5 rounded-full", index < free.left ? "bg-[#25D366]" : "bg-white/20")}
            />
          ))}
        </span>
        <span className="text-sm font-semibold">{label}</span>
        <span className="ml-auto shrink-0 text-xs text-white/55">com marca · vira à meia-noite</span>
      </div>
      <ExtraNote free={free} />
    </>
  )
}

/** Sem o WhatsApp confirmado, o que a confirmação libera. */
function ExtraNote({ free }: { free: FreeToday }) {
  if (!free.verified && free.unlock > 0) {
    return (
      <p className="mt-2 text-xs text-white/60">
        Sem o WhatsApp confirmado, é {free.perDay === 1 ? "1 grátis" : `${free.perDay} grátis`} por dia. Confirme o seu
        e ganhe {free.perDay + free.unlock} por dia.
      </p>
    )
  }
  return null
}
