import type { Metadata } from "next"
import { Suspense } from "react"
import Link from "next/link"
import { redirect } from "next/navigation"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { BookmarkPlusIcon } from "@/components/icons/bookmark-plus"
import { ClapIcon } from "@/components/icons/clap"
import { SendIcon } from "@/components/icons/send"
import { AccountTabs } from "@/components/account/account-tabs"
import { SignOutButton } from "@/components/auth/account-button"
import { CreditWallet } from "@/components/credits/credit-wallet"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { CreatePackForm } from "@/components/packs/create-pack-form"
import { PackCover } from "@/components/packs/pack-cover"
import { getCurrentUser } from "@/lib/auth"
import { creditBalance } from "@/lib/credits"
import { MAX_STICKERS_PER_PACK } from "@/lib/pack-rules"
import { listPacks } from "@/lib/packs"

export const metadata: Metadata = {
  title: "Meus pacotes · Figurinhas com áudio",
  robots: { index: false },
}

export default function PacotesPage() {
  return (
    <div className="py-6">
      <AccountTabs current="/pacotes" />
      <Suspense fallback={<PacksSkeleton />}>
        <PackList />
      </Suspense>
    </div>
  )
}

async function PackList() {
  const user = await getCurrentUser()
  if (!user) redirect("/entrar?volta=%2Fpacotes")
  const [packs, balance] = await Promise.all([
    listPacks(user.id).catch(() => null),
    creditBalance(user.id).catch(() => null),
  ])

  return (
    <>
      <CreditWallet balance={balance} buy />

      <h1 className="mt-8 text-3xl font-bold tracking-tight sm:text-4xl">Meus pacotes</h1>
      <p className="mt-2 max-w-xl text-[#111B21]/70">
        Junte até {MAX_STICKERS_PER_PACK} figurinhas num pacote e receba todas de uma vez no WhatsApp.
      </p>

      <section aria-labelledby="novo-pacote" className="mt-6 rounded-[1.75rem] bg-white p-5 ring-1 ring-[#111B21]/8 sm:p-6">
        <h2 id="novo-pacote" className="flex items-center gap-2 text-lg font-bold">
          <span className="text-[#008069]" aria-hidden="true">
            <AnimatedIcon icon={BookmarkPlusIcon} size={20} />
          </span>
          Novo pacote
        </h2>
        <p className="mt-1 mb-4 text-sm text-[#111B21]/65">
          Dê um nome, tipo &ldquo;Memes do trabalho&rdquo;, e depois salve figurinhas nele pelo feed.
        </p>
        <CreatePackForm />
      </section>

      <section className="mt-10" aria-labelledby="lista-pacotes">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="lista-pacotes" className="text-2xl font-bold tracking-tight">
            Seus pacotes
          </h2>
          {packs && packs.length > 0 ? (
            <span className="text-sm font-medium text-[#111B21]/55">
              {packs.length === 1 ? "1 pacote" : `${packs.length} pacotes`}
            </span>
          ) : null}
        </div>

        {packs === null ? (
          <p role="alert" className="mt-4 rounded-2xl bg-[#FDECEC] p-4 text-[#7a1717]">
            Não deu para carregar seus pacotes. Atualize a página.
          </p>
        ) : packs.length === 0 ? (
          <EmptyPacks />
        ) : (
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {packs.map((pack) => {
              const fill = Math.min(100, Math.round((pack.count / MAX_STICKERS_PER_PACK) * 100))
              return (
                <li key={pack.id}>
                  <Link
                    href={`/pacotes/${pack.id}`}
                    className="block overflow-hidden rounded-[1.5rem] bg-white shadow-[0_10px_30px_-22px_rgba(17,27,33,0.6)] ring-1 ring-[#111B21]/8 outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-[#25D366]"
                  >
                    <PackCover covers={pack.covers} />
                    <div className="p-3">
                      <p className="truncate font-semibold">{pack.name}</p>
                      <p className="mt-0.5 text-xs text-[#111B21]/60">
                        {pack.count} de {MAX_STICKERS_PER_PACK} figurinhas
                      </p>
                      <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-[#111B21]/8" aria-hidden="true">
                        <span className="block h-full rounded-full bg-[#25D366]" style={{ width: `${fill}%` }} />
                      </span>
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <div className="mt-12 flex flex-wrap items-center justify-between gap-2 border-t border-[#111B21]/10 pt-4">
        <p className="min-w-0 truncate text-sm text-[#111B21]/60">
          Conectado como <span className="font-medium text-[#111B21]/80">{user.email}</span>
        </p>
        <SignOutButton />
      </div>
    </>
  )
}

const EMPTY_STEPS = [
  { icon: BookmarkPlusIcon, text: "Crie um pacote com o nome que quiser." },
  { icon: ClapIcon, text: "No feed, toque em salvar no pacote." },
  { icon: SendIcon, text: "Receba todas de uma vez no WhatsApp." },
]

function EmptyPacks() {
  return (
    <div className="mt-4 rounded-[2rem] bg-white p-6 ring-1 ring-[#111B21]/8 sm:p-8">
      <div className="flex items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[#E6FFDA] text-[#008069]">
          <WhatsappIcon className="size-6" />
        </span>
        <div>
          <p className="text-lg font-semibold">Nenhum pacote ainda</p>
          <p className="text-sm text-[#111B21]/65">Em três passos você manda várias figurinhas de uma vez.</p>
        </div>
      </div>
      <ol className="mt-5 grid gap-2 sm:grid-cols-3">
        {EMPTY_STEPS.map((step, index) => (
          <li key={step.text} className="flex items-center gap-3 rounded-2xl bg-[#FCF5EB] p-3 text-sm">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white text-[#008069]" aria-hidden="true">
              <AnimatedIcon icon={step.icon} size={16} />
            </span>
            <span>
              <span className="font-semibold text-[#111B21]/45">{index + 1}. </span>
              {step.text}
            </span>
          </li>
        ))}
      </ol>
      <Link
        href="/#feed"
        className="mt-5 inline-flex h-11 items-center gap-1.5 rounded-full border border-[#111B21] px-5 text-sm font-semibold transition-colors hover:bg-[#111B21]/5"
      >
        Explorar o feed
        <AnimatedIcon icon={ClapIcon} size={16} />
      </Link>
    </div>
  )
}

function PacksSkeleton() {
  return (
    <div aria-label="Carregando pacotes">
      <div className="h-40 animate-pulse rounded-[1.75rem] bg-[#111B21]/8" />
      <div className="mt-8 h-10 w-56 animate-pulse rounded-full bg-[#111B21]/8" />
      <div className="mt-6 h-40 animate-pulse rounded-[1.75rem] bg-[#111B21]/8" />
      <ul className="mt-14 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <li key={index} className="aspect-[4/5] animate-pulse rounded-[1.5rem] bg-[#111B21]/8" />
        ))}
      </ul>
    </div>
  )
}
