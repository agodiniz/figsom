import { DEFAULT_NAME } from "@/lib/whatsapp-entry"
import Link from "next/link"
import { io } from "next/cache"
import { DailyThemeCard } from "@/components/home/daily-theme-card"
import { HomeInviteCard } from "@/components/home/invite-card"
import { SpotlightCard } from "@/components/home/spotlight-card"
import { StickerCover } from "@/components/home/sticker-cover"
import type { CurrentUser } from "@/lib/auth"
import { dailyTheme, themeDay } from "@/lib/daily-theme"
import { publicConfig } from "@/lib/public-config"
import {
  homeHighlights,
  homePack,
  recentFriends,
  stickerSpotlight,
  type Friends,
  type Highlight,
  type HomePack,
} from "@/lib/home-activity"

/**
 * A home social de quem entrou, em /inicio. O próximo gesto é mandar, ouvir ou reagir: no topo, o que aconteceu com
 * a figurinha da pessoa (quem ouviu, reagiu, comentou ou pediu); depois o tema do dia, quem passou pelas suas,
 * destaques da galera, o pacote do grupo e o convite. Abrir / com sessão vai para /criar. O saldo fica no selo do topo.
 * Sem ofensiva, ranking, placar ou pontos: nada aqui conta posição nem cobra volta diária.
 * A ativação do WhatsApp fica na faixa do topo (components/account/whatsapp-confirm-banner.tsx).
 */
export async function SignedInHome({ user }: { user: CurrentUser }) {
  await io()
  const [spotlight, friends, highlights, pack] = await Promise.all([
    stickerSpotlight(user.id).catch(() => undefined),
    recentFriends(user.id).catch(() => null),
    homeHighlights(user.id).catch(() => []),
    homePack(user.id).catch(() => null),
  ])
  const firstName = user.name === DEFAULT_NAME ? "" : user.name.trim().split(/\s+/)[0]
  const day = themeDay()

  const inviteCredits = (await publicConfig()).convite.creditos

  return (
    <div className="mx-auto grid max-w-2xl gap-5 py-6" data-testid="signed-in-home">
      <h1 className="text-3xl font-bold tracking-tight">{firstName ? `Olá, ${firstName}` : "Olá"}</h1>

      {spotlight ? (
        <SpotlightCard spotlight={spotlight} />
      ) : spotlight === null ? (
        <section
          aria-labelledby="sua-figurinha"
          data-testid="home-spotlight-empty"
          className="grid gap-1.5 rounded-[1.75rem] bg-white p-5 ring-1 ring-[#111B21]/8"
        >
          <h2 id="sua-figurinha" className="text-xs font-bold tracking-wider text-[#111B21]/60 uppercase">
            Sua figurinha
          </h2>
          <p className="text-xl font-bold">Nenhuma figurinha ainda</p>
          <p className="text-[15px] leading-snug text-[#111B21]/65">
            Toque em Criar, cole um link ou envie um vídeo. Depois é só mandar para um amigo e ver quem ouviu.
          </p>
        </section>
      ) : (
        <p role="alert" className="rounded-2xl bg-[#FCF5EB] p-4 text-sm">
          Não deu para carregar suas figurinhas agora. Atualize a página.
        </p>
      )}

      <DailyThemeCard day={day} theme={dailyTheme(day)} />

      {friends ? <FriendsCard friends={friends} /> : null}

      {highlights.length > 0 ? <Highlights highlights={highlights} /> : null}

      <PackCard pack={pack} />

      {inviteCredits > 0 ? <HomeInviteCard credits={inviteCredits} /> : null}
    </div>
  )
}

const cardLabel = "text-xs font-bold tracking-wider text-[#111B21]/60 uppercase"

function FriendsCard({ friends }: { friends: Friends }) {
  const { names, total } = friends
  const shown = names.slice(0, 3)
  const rest = total - shown.length
  const who =
    shown.length === 0
      ? ""
      : rest > 0
        ? `${shown.join(", ")} e mais ${rest}`
        : shown.length === 1
          ? shown[0]
          : `${shown.slice(0, -1).join(", ")} e ${shown.at(-1)}`
  return (
    <section
      aria-labelledby="amigos"
      data-testid="home-friends"
      className="grid gap-3 rounded-[1.75rem] bg-white p-5 ring-1 ring-[#111B21]/8"
    >
      <h2 id="amigos" className={cardLabel}>
        Amigos
      </h2>
      {total === 0 ? (
        <p className="text-[15px] leading-relaxed text-[#111B21]/65">
          Quando alguém reagir ou comentar nas suas, o nome aparece aqui.
        </p>
      ) : (
        <>
          <ul className="flex flex-wrap gap-2" aria-hidden="true">
            {names.map((name, index) => (
              <li
                key={`${name}-${index}`}
                className="grid size-11 place-items-center rounded-full bg-[#E6F2DC] text-xs font-bold text-[#103928]"
              >
                {Array.from(name.replace(/[^\p{L}\p{N}]/gu, "")).slice(0, 2).join("").toUpperCase() || "?"}
              </li>
            ))}
          </ul>
          <p className="text-[15px] leading-relaxed text-[#111B21]/65">
            {who} {total === 1 ? "passou" : "passaram"} pelas suas nesta semana.
          </p>
        </>
      )}
    </section>
  )
}

function Highlights({ highlights }: { highlights: Highlight[] }) {
  return (
    <section aria-labelledby="destaques" data-testid="home-highlights" className="grid gap-3">
      <h2 id="destaques" className={`${cardLabel} px-1`}>
        Destaques
      </h2>
      <div className="grid grid-cols-2 gap-3">
        {highlights.map((sticker) => (
          <Link
            key={sticker.id}
            href={`/feed/${encodeURIComponent(sticker.id)}`}
            className="grid gap-2 rounded-[1.5rem] bg-white p-2.5 ring-1 ring-[#111B21]/8 outline-none transition-shadow hover:ring-[#111B21]/20 focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
          >
            <StickerCover src={sticker.thumbnailUrl} play className="aspect-[4/3] w-full rounded-[1.1rem]" />
            <span className="min-w-0 px-1 pb-1">
              <span className="block truncate font-bold">{sticker.title?.trim() || "Figurinha"}</span>
              <span className="block text-[13px] text-[#111B21]/60">Ouvir · Reagir · Mandar</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}

function PackCard({ pack }: { pack: HomePack | null }) {
  const box =
    "grid gap-2 rounded-[1.75rem] bg-white p-5 ring-1 ring-[#111B21]/8 outline-none transition-shadow hover:ring-[#111B21]/20 focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
  if (!pack) {
    return (
      <Link href="/pacotes" className={box} data-testid="home-pack-empty">
        <span className={cardLabel}>Pacote do grupo</span>
        <span className="text-lg font-bold">Junte as figurinhas da turma</span>
        <span className="text-[15px] leading-relaxed text-[#111B21]/65">
          Monte um pacote e mande o link no grupo. Quem abrir vê que foi você que fez.
        </span>
      </Link>
    )
  }
  return (
    <Link href={`/pacotes/${pack.id}`} className={box} data-testid="home-pack">
      <span className={cardLabel}>Pacote do grupo</span>
      <span className="truncate text-lg font-bold">{pack.name}</span>
      <span className="text-[15px] text-[#111B21]/65">
        por você{pack.viewers > 0 ? " · figurinheiro do grupo" : ""}
      </span>
      <span className="mt-1 flex gap-2">
        {pack.covers.map((cover, index) => (
          <StickerCover key={`${cover}-${index}`} src={cover} className="size-16 rounded-2xl" />
        ))}
      </span>
      <span className="text-[15px] text-[#111B21]/65">
        {pack.count === 1 ? "1 figurinha" : `${pack.count} figurinhas`}
        {pack.viewers > 0
          ? ` · aberto por ${pack.viewers === 1 ? "1 pessoa" : `${pack.viewers} pessoas`}`
          : " · mande o link no grupo"}
      </span>
    </Link>
  )
}
