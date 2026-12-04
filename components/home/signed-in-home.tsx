import Link from "next/link"
import { RecentStickerTile } from "@/components/home/recent-sticker-tile"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { AudioLinesIcon } from "@/components/icons/audio-lines"
import { ChevronRightIcon } from "@/components/icons/chevron-right"
import { Button } from "@/components/ui/button"
import type { CurrentUser } from "@/lib/auth"
import { creditBalance, freeToday, type FreeToday } from "@/lib/credits"
import { INVITE_EXTRA } from "@/lib/free-quota"
import { listMyStickers } from "@/lib/my-stickers"

/** Quantas das últimas figurinhas da conta aparecem na home (duas linhas de duas no celular). */
const RECENT_STICKERS = 4

/**
 * A home de quem entrou: saudação, as grátis de hoje ou o saldo (nunca os dois), "Criar figurinha", as últimas
 * figurinhas da conta e os atalhos para o feed e a carteira. A ativação do WhatsApp fica por conta da faixa do topo
 * (components/account/whatsapp-confirm-banner.tsx), que não tem "fechar". Preço e pacotes ficam na Carteira e em
 * /creditos; o feed completo, em /feed.
 */
export async function SignedInHome({ user }: { user: CurrentUser }) {
  const [balance, free, stickers] = await Promise.all([
    creditBalance(user.id).catch(() => null),
    freeToday(user.id).catch(() => null),
    listMyStickers(user.id).catch(() => null),
  ])
  const hasCredits = balance !== null && balance > 0
  const recent = (stickers ?? []).filter((sticker) => !sticker.isHidden).slice(0, RECENT_STICKERS)
  const firstName = user.name.trim().split(/\s+/)[0]

  return (
    <div className="mx-auto grid max-w-xl gap-5 py-6" data-testid="signed-in-home">
      <h1 className="text-2xl font-bold tracking-tight">{firstName ? `Olá, ${firstName}` : "Olá"}</h1>

      {hasCredits ? <BalanceCard balance={balance} /> : <FreeCard free={free} />}

      <Button asChild className="h-14 w-full text-lg font-bold">
        <Link href="/criar">
          Criar figurinha
          <AnimatedIcon icon={AudioLinesIcon} />
        </Link>
      </Button>

      <section aria-labelledby="suas-ultimas" className="mt-2">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 id="suas-ultimas" className="text-lg font-bold tracking-tight">
            Suas últimas
          </h2>
          <Link href="/figurinhas" className="text-sm font-semibold text-[#008069] underline-offset-4 hover:underline">
            Ver todas
          </Link>
        </div>
        {stickers === null ? (
          <p role="alert" className="rounded-2xl bg-[#FCF5EB] p-4 text-sm">
            Não deu para carregar suas figurinhas agora. Atualize a página.
          </p>
        ) : recent.length === 0 ? (
          <div className="grid grid-cols-2 gap-3" data-testid="home-recent-empty">
            <div className="grid aspect-square place-items-center rounded-[1.5rem] border border-dashed border-[#111B21]/15 p-4 text-center text-sm text-[#111B21]/45">
              ainda não tem
            </div>
            <div aria-hidden="true" className="aspect-square rounded-[1.5rem] border border-dashed border-[#111B21]/15" />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {recent.map((sticker) => (
              <RecentStickerTile key={sticker.id} sticker={sticker} sealed={!hasCredits} />
            ))}
          </div>
        )}
      </section>

      <nav aria-label="Atalhos" className="grid">
        <ShortcutLink href="/feed" label="Ver o feed" />
        <ShortcutLink
          href="/carteira"
          label="Carteira"
          hint={hasCredits || INVITE_EXTRA <= 0 ? "saldo e Pix" : "saldo, Pix e convite"}
        />
      </nav>
    </div>
  )
}

/** Sem saldo: quantas grátis ainda restam hoje, com a barra do que já foi usado. */
function FreeCard({ free }: { free: FreeToday | null }) {
  if (!free) {
    return (
      <p className="rounded-[1.5rem] bg-white p-4 text-sm text-[#111B21]/70 ring-1 ring-[#111B21]/8">
        Não deu para ver suas grátis de hoje agora.
      </p>
    )
  }
  const usedShare = free.perDay > 0 ? Math.min(1, free.used / free.perDay) : 1
  return (
    <div className="rounded-[1.5rem] bg-white p-4 ring-1 ring-[#111B21]/8" data-testid="home-free-card">
      <p>
        Restam{" "}
        <strong>
          {free.left} de {free.perDay}
        </strong>{" "}
        de graça hoje
      </p>
      <div
        role="progressbar"
        aria-label="Grátis usadas hoje"
        aria-valuemin={0}
        aria-valuemax={free.perDay}
        aria-valuenow={Math.min(free.used, free.perDay)}
        className="mt-3 h-2 overflow-hidden rounded-full bg-[#111B21]/10"
      >
        <div className="h-full rounded-full bg-[#111B21]/45" style={{ width: `${usedShare * 100}%` }} />
      </div>
    </div>
  )
}

/** Com saldo: só o saldo. As grátis do dia só valem quando ele acaba, então não aparecem junto. */
function BalanceCard({ balance }: { balance: number }) {
  return (
    <div className="rounded-[1.5rem] bg-white p-4 ring-1 ring-[#111B21]/8" data-testid="home-balance-card">
      <p className="text-lg font-bold tabular-nums">{balance === 1 ? "1 crédito" : `${balance} créditos`}</p>
      <p className="mt-1 text-sm leading-relaxed text-[#111B21]/70">
        Cada figurinha usa 1 e sai sem selo. As de graça voltam quando o saldo acaba.
      </p>
    </div>
  )
}

function ShortcutLink({ href, label, hint }: { href: string; label: string; hint?: string }) {
  return (
    <Link
      href={href}
      className="flex h-12 items-center gap-2 border-b border-[#111B21]/10 outline-none hover:text-[#008069] focus-visible:text-[#008069]"
    >
      <span className="font-semibold">{label}</span>
      {hint ? <span className="text-sm text-[#111B21]/55">{hint}</span> : null}
      <AnimatedIcon icon={ChevronRightIcon} size={18} className="ml-auto" />
    </Link>
  )
}
