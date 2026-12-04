import Link from "next/link"
import { CreditWallet } from "@/components/credits/credit-wallet"
import { RecentStickerTile } from "@/components/home/recent-sticker-tile"
import { AnimatedIcon, type IconComponent } from "@/components/icons/animated-icon"
import { AudioLinesIcon } from "@/components/icons/audio-lines"
import { BookmarkIcon } from "@/components/icons/bookmark"
import { ChevronRightIcon } from "@/components/icons/chevron-right"
import { CompassIcon, StickerIcon } from "@/components/icons/custom"
import { SendIcon } from "@/components/icons/send"
import type { CurrentUser } from "@/lib/auth"
import { creditBalance, freeToday } from "@/lib/credits"
import { INVITE_EXTRA } from "@/lib/free-quota"
import { listMyStickers } from "@/lib/my-stickers"

/** Quantas das últimas figurinhas da conta aparecem na home (duas linhas de duas no celular, uma de quatro no desktop). */
const RECENT_STICKERS = 4

/**
 * A home de quem entrou: saudação, "Criar figurinha", a carteira (o mesmo cartão da página Carteira: saldo, grátis
 * do dia, compra e extrato), as últimas figurinhas da conta e atalhos. A ativação do WhatsApp fica por conta da faixa
 * do topo (components/account/whatsapp-confirm-banner.tsx), que não tem "fechar". O feed completo fica em /feed.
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
    <div className="mx-auto grid max-w-2xl gap-6 py-6" data-testid="signed-in-home">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">{firstName ? `Olá, ${firstName}` : "Olá"}</h1>
        <p className="mt-1 text-[#111B21]/65">Cole um link ou envie um vídeo e a figurinha chega com som no seu WhatsApp.</p>
      </header>

      <Link
        href="/criar"
        data-testid="home-create"
        className="group flex items-center gap-4 rounded-[1.75rem] bg-[#25D366] p-5 text-[#103928] shadow-[0_10px_30px_-12px_rgba(37,211,102,0.7)] outline-none transition-colors hover:bg-[#1ebe5d] focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
      >
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-white/35" aria-hidden="true">
          <AnimatedIcon icon={AudioLinesIcon} size={24} trigger="a" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg leading-tight font-bold">Criar figurinha</span>
          <span className="block text-sm text-[#103928]/75">TikTok, Reels ou vídeo do celular</span>
        </span>
        <AnimatedIcon icon={ChevronRightIcon} size={22} trigger="a" className="shrink-0 transition-transform group-hover:translate-x-0.5" />
      </Link>

      <CreditWallet balance={balance} free={free} buy />

      <section aria-labelledby="suas-ultimas">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="suas-ultimas" className="text-xl font-bold tracking-tight">
            Suas últimas
          </h2>
          {recent.length > 0 ? (
            <Link
              href="/figurinhas"
              className="inline-flex h-10 items-center text-sm font-semibold text-[#008069] underline-offset-4 outline-none hover:underline focus-visible:underline"
            >
              Ver todas
            </Link>
          ) : null}
        </div>
        {stickers === null ? (
          <p role="alert" className="rounded-2xl bg-[#FCF5EB] p-4 text-sm">
            Não deu para carregar suas figurinhas agora. Atualize a página.
          </p>
        ) : recent.length === 0 ? (
          <div
            data-testid="home-recent-empty"
            className="flex items-center gap-4 rounded-[1.75rem] border border-dashed border-[#111B21]/15 p-5"
          >
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[#E6FFDA] text-[#008069]" aria-hidden="true">
              <AnimatedIcon icon={StickerIcon} size={24} autoplay />
            </span>
            <p className="text-sm leading-relaxed text-[#111B21]/70">
              <strong className="block text-base text-[#111B21]">Nenhuma figurinha ainda</strong>
              As que você criar conectado aparecem aqui.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {recent.map((sticker) => (
              <RecentStickerTile key={sticker.id} sticker={sticker} sealed={!hasCredits} />
            ))}
          </div>
        )}
      </section>

      <nav aria-label="Atalhos" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Shortcut href="/feed" icon={CompassIcon} title="Ver o feed" body="Figurinhas da galera para reagir e mandar" />
        {!hasCredits && INVITE_EXTRA > 0 ? (
          <Shortcut
            href="/convidar"
            icon={SendIcon}
            title="Convidar amigos"
            body={`Ganhe +${INVITE_EXTRA} grátis no dia em que cada um entrar`}
          />
        ) : (
          <Shortcut href="/pacotes" icon={BookmarkIcon} title="Seus pacotes" body="Junte figurinhas e mande de uma vez" />
        )}
      </nav>
    </div>
  )
}

function Shortcut({ href, icon, title, body }: { href: string; icon: IconComponent; title: string; body: string }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-[1.5rem] bg-white p-4 ring-1 ring-[#111B21]/8 outline-none transition-shadow hover:ring-[#111B21]/20 focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#E6FFDA] text-[#008069]" aria-hidden="true">
        <AnimatedIcon icon={icon} size={22} trigger="a" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-[#111B21]/60">{body}</span>
      </span>
      <AnimatedIcon icon={ChevronRightIcon} size={18} trigger="a" className="shrink-0 text-[#111B21]/40" />
    </Link>
  )
}
