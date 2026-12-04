import Link from "next/link"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { SendDialog } from "@/components/gallery/sticker-card"
import { StickerCover } from "@/components/home/sticker-cover"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { REACTION_ICONS } from "@/components/icons/reactions"
import { SendIcon } from "@/components/icons/send"
import { PlayIcon } from "@/components/icons/play"
import type { Spotlight, SpotlightEvent } from "@/lib/home-activity"
import { mediaPath } from "@/lib/media-url"
import { reactionInfo } from "@/lib/reactions"
import { isSocialSticker } from "@/lib/types"

const SEND_NOTE = "Ela toca som quando abrir. Como você quer mandar?"

/**
 * "Sua figurinha" na home logada. Sem movimento: o próximo passo é mandar. Com movimento de outras pessoas: quantas
 * ouviram, quem reagiu ou comentou, e mandar de novo. O primeiro sinal de que alguém ouviu é o que mais pesa para
 * quem acabou de criar, por isso ele fica no topo da home.
 */
export function SpotlightCard({ spotlight }: { spotlight: Spotlight }) {
  const { sticker, people, names, events } = spotlight
  const title = sticker.title?.trim() || "Sua figurinha"
  const watchHref = isSocialSticker(sticker) ? `/feed/${encodeURIComponent(sticker.id)}` : "/figurinhas"
  const poster = mediaPath(sticker.thumbnailUrl)
  const played = people > 0

  return (
    <section
      aria-labelledby="sua-figurinha"
      data-testid="home-spotlight"
      className="grid gap-4 rounded-[1.75rem] bg-white p-5 ring-1 ring-[#111B21]/8"
    >
      <h2 id="sua-figurinha" className="text-xs font-bold tracking-wider text-[#111B21]/60 uppercase">
        {played ? "Sua figurinha foi tocada" : "Sua figurinha"}
      </h2>

      <div className="flex items-center gap-4">
        <Link
          href={watchHref}
          aria-label={`Ouvir ${title}`}
          className="shrink-0 rounded-[1.25rem] outline-none focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
        >
          <StickerCover src={sticker.thumbnailUrl} play className="size-22 rounded-[1.25rem]" />
        </Link>
        <div className="min-w-0">
          {played ? (
            <>
              <p className="text-xl leading-tight font-bold">
                {people === 1 ? "1 pessoa ouviu" : `${people} pessoas ouviram`}
              </p>
              <p className="mt-1 text-[15px] leading-snug text-[#111B21]/65">
                {names.length > 0 ? listNames(names) : "Pelo site e pelo WhatsApp"} · {title}
              </p>
            </>
          ) : (
            <>
              <p className="text-xl leading-tight font-bold">Ninguém ouviu ainda</p>
              <p className="mt-1 text-[15px] leading-snug text-[#111B21]/65">
                Mande para um amigo. Quando alguém ouvir, reagir ou pedir a sua, aparece aqui.
              </p>
            </>
          )}
        </div>
      </div>

      {played && events.length > 0 ? (
        <ul className="grid gap-2.5" data-testid="home-spotlight-events">
          {events.map((event) => (
            <li key={`${event.kind}-${event.at}-${"name" in event ? event.name : ""}`} className="flex items-center gap-3">
              <EventAvatar event={event} />
              <span className="text-[15px] font-medium">{eventText(event)}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <div className={played ? "flex flex-wrap gap-2" : "grid gap-2"}>
        <SendDialog
          sticker={sticker}
          title={title}
          poster={poster}
          description={SEND_NOTE}
          className={
            played
              ? "inline-flex h-11 items-center gap-2 rounded-full bg-[#25D366] px-5 text-sm font-bold text-[#103928] outline-none transition-colors hover:bg-[#1ebe5d] focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
              : "flex h-13 w-full items-center justify-center gap-2 rounded-[1.25rem] bg-[#25D366] text-base font-bold text-[#103928] outline-none transition-colors hover:bg-[#1ebe5d] focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
          }
        >
          <WhatsappIcon className="size-5" />
          {played ? "Mandar de novo" : "Mandar no WhatsApp"}
        </SendDialog>
        <Link
          href={watchHref}
          className="inline-flex h-11 w-fit items-center gap-1.5 rounded-full bg-[#F2EEE6] px-4 text-sm font-semibold text-[#103928] outline-none transition-colors hover:bg-[#E9E4DA] focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
        >
          <AnimatedIcon icon={PlayIcon} size={16} />
          Ouvir
        </Link>
      </div>
    </section>
  )
}

function listNames(names: string[]) {
  if (names.length === 1) return names[0]
  return `${names.slice(0, -1).join(", ")} e ${names.at(-1)}`
}

function eventText(event: SpotlightEvent) {
  switch (event.kind) {
    case "reaction":
      return `${event.name} reagiu ${reactionInfo(event.reaction).label.toLowerCase()}`
    case "comment":
      return `${event.name} comentou`
    case "sends":
      return event.count === 1 ? "1 pessoa pediu no WhatsApp" : `${event.count} pessoas pediram no WhatsApp`
    case "views":
      return event.count === 1 ? "1 pessoa ouviu até o fim no site" : `${event.count} pessoas ouviram até o fim no site`
  }
}

function initials(name: string) {
  return Array.from(name.replace(/[^\p{L}\p{N}]/gu, "")).slice(0, 2).join("").toUpperCase() || "?"
}

function EventAvatar({ event }: { event: SpotlightEvent }) {
  const base = "relative grid size-10 shrink-0 place-items-center rounded-full text-xs font-bold"
  if (event.kind === "reaction") {
    const info = reactionInfo(event.reaction)
    return (
      <span className={`${base} bg-[#E6F2DC] text-[#103928]`} aria-hidden="true">
        {initials(event.name)}
        <span
          className="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full text-white ring-2 ring-white"
          style={{ backgroundColor: info.color }}
        >
          <AnimatedIcon icon={REACTION_ICONS[event.reaction]} size={12} />
        </span>
      </span>
    )
  }
  if (event.kind === "comment") {
    return (
      <span className={`${base} bg-[#E6F2DC] text-[#103928]`} aria-hidden="true">
        {initials(event.name)}
      </span>
    )
  }
  return (
    <span className={`${base} bg-[#E6FFDA] text-[#008069]`} aria-hidden="true">
      <AnimatedIcon icon={event.kind === "sends" ? SendIcon : PlayIcon} size={18} />
    </span>
  )
}
