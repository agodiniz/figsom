import type { Metadata } from "next"
import { Suspense } from "react"
import Link from "next/link"
import { redirect } from "next/navigation"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { BookmarkIcon } from "@/components/icons/bookmark"
import { ClapIcon } from "@/components/icons/clap"
import { SignOutButton } from "@/components/auth/account-button"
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
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Meus pacotes</h1>
      <p className="mt-2 max-w-xl text-[#111B21]/70">
        Junte até {MAX_STICKERS_PER_PACK} figurinhas num pacote e receba todas de uma vez no WhatsApp.
      </p>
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
      <Link
        href="/creditos"
        className="mt-6 flex items-center justify-between gap-3 rounded-[1.5rem] bg-[#103928] px-5 py-4 text-white outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-[#25D366]"
      >
        <span>
          <span className="block text-sm text-white/75">Figurinhas com som</span>
          <span className="text-xl font-bold">
            {balance === null ? "Ver créditos" : balance === 1 ? "1 crédito" : `${balance} créditos`}
          </span>
        </span>
        <span className="rounded-full bg-[#25D366] px-4 py-2 text-sm font-bold text-[#103928]">Comprar</span>
      </Link>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <CreatePackForm />
        <div className="flex items-center justify-between gap-2 sm:ml-auto">
          <span className="truncate text-sm text-[#111B21]/60">{user.email}</span>
          <SignOutButton />
        </div>
      </div>

      {packs === null ? (
        <p role="alert" className="mt-8 rounded-2xl bg-[#FDECEC] p-4 text-[#7a1717]">
          Não deu para carregar seus pacotes. Atualize a página.
        </p>
      ) : packs.length === 0 ? (
        <div className="mt-8 grid place-items-center gap-3 rounded-[2rem] bg-white p-10 text-center ring-1 ring-[#111B21]/8">
          <span className="grid size-14 place-items-center rounded-full bg-[#E6FFDA] text-[#008069]">
            <AnimatedIcon icon={BookmarkIcon} size={28} autoplay />
          </span>
          <p className="text-lg font-semibold">Nenhum pacote ainda.</p>
          <p className="max-w-sm text-sm text-[#111B21]/65">
            Crie um pacote acima ou, na galeria, toque em salvar no pacote de qualquer figurinha.
          </p>
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#008069] underline-offset-4 hover:underline">
            Ir para a galeria
            <AnimatedIcon icon={ClapIcon} size={16} />
          </Link>
        </div>
      ) : (
        <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {packs.map((pack) => (
            <li key={pack.id}>
              <Link
                href={`/pacotes/${pack.id}`}
                className="block overflow-hidden rounded-[1.5rem] bg-white shadow-[0_10px_30px_-22px_rgba(17,27,33,0.6)] ring-1 ring-[#111B21]/8 outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-[#25D366]"
              >
                <PackCover covers={pack.covers} />
                <div className="p-3">
                  <p className="truncate font-semibold">{pack.name}</p>
                  <p className="text-xs text-[#111B21]/60">
                    {pack.count === 1 ? "1 figurinha" : `${pack.count} figurinhas`}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function PacksSkeleton() {
  return (
    <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4" aria-label="Carregando pacotes">
      {Array.from({ length: 4 }, (_, index) => (
        <li key={index} className="aspect-[4/5] animate-pulse rounded-[1.5rem] bg-[#111B21]/8" />
      ))}
    </ul>
  )
}
