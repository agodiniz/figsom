import type { Metadata } from "next"
import { Suspense } from "react"
import { redirect } from "next/navigation"
import { CreditStatement } from "@/components/credits/credit-statement"
import { CreditWallet } from "@/components/credits/credit-wallet"
import { getCurrentUser } from "@/lib/auth"
import { creditBalance, creditStatement, creditSummary, freeToday, type StatementSummary } from "@/lib/credits"

// Página privada: lê a sessão e os lançamentos na hora do pedido.
export const instant = false

export const metadata: Metadata = {
  title: "Carteira · Figurinhas com áudio",
  robots: { index: false },
}

export default function CarteiraPage() {
  return (
    <div className="mx-auto max-w-xl py-6">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Carteira</h1>
      <p className="mt-2 text-[#111B21]/70">Seu saldo e o extrato: quando seus créditos entraram, em quais figurinhas foram usados e as grátis do dia.</p>
      <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-[2rem] bg-[#111B21]/8" />}>
        <Statement />
      </Suspense>
    </div>
  )
}

/**
 * A ativação do WhatsApp aqui fica por conta da faixa do topo e do modal (components/account): a página mostra
 * só o saldo e o extrato.
 */
async function Statement() {
  const user = await getCurrentUser()
  if (!user) redirect("/entrar?volta=%2Fcarteira")
  const [balance, page, summary, free] = await Promise.all([
    creditBalance(user.id).catch(() => null),
    creditStatement(user.id).catch(() => null),
    creditSummary(user.id).catch(() => null),
    freeToday(user.id).catch(() => null),
  ])

  return (
    <div className="mt-6 grid grid-cols-1 gap-5">
      <CreditWallet balance={balance} free={free} buy statement={false} />

      <h2 className="mt-2 text-xl font-bold tracking-tight">Extrato</h2>

      {page === null ? (
        <p role="alert" className="rounded-2xl bg-[#FCF5EB] p-4 text-sm">
          Não deu para carregar o extrato agora. Atualize a página.
        </p>
      ) : page.entries.length === 0 ? (
        <p className="rounded-[1.75rem] bg-white p-6 text-center text-sm text-[#111B21]/65 ring-1 ring-[#111B21]/8">
          Nenhuma movimentação ainda. Quando você comprar créditos ou usar no WhatsApp, aparece aqui.
        </p>
      ) : (
        <>
          {summary ? <Summary summary={summary} /> : null}
          <CreditStatement initial={page} />
        </>
      )}

      <p className="text-center text-xs leading-relaxed text-[#111B21]/55">
        Com saldo, cada figurinha usa 1 crédito e sai sem selo. As grátis do dia só valem quando o saldo acaba, e
        aparecem aqui as pedidas pelo WhatsApp confirmado na sua conta.
      </p>
    </div>
  )
}

/** Totais de todo o extrato, não só das movimentações já carregadas. */
function Summary({ summary }: { summary: StatementSummary }) {
  const { added, used, free } = summary
  return (
    <dl className="grid grid-cols-3 gap-3">
      <div className="rounded-2xl bg-white p-4 ring-1 ring-[#111B21]/8">
        <dt className="text-xs font-medium text-[#111B21]/60">Entraram</dt>
        <dd className="mt-1 text-2xl font-bold text-[#008069] tabular-nums">+{added}</dd>
      </div>
      <div className="rounded-2xl bg-white p-4 ring-1 ring-[#111B21]/8">
        <dt className="text-xs font-medium text-[#111B21]/60">Usados</dt>
        <dd className="mt-1 text-2xl font-bold tabular-nums">−{used}</dd>
      </div>
      <div className="rounded-2xl bg-white p-4 ring-1 ring-[#111B21]/8">
        <dt className="text-xs font-medium text-[#111B21]/60">Grátis</dt>
        <dd className="mt-1 text-2xl font-bold tabular-nums">{free}</dd>
      </div>
    </dl>
  )
}
