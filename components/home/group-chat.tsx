import {
  ArrowLeft,
  BatteryFull,
  Camera,
  CheckCheck,
  EllipsisVertical,
  Mic,
  Paperclip,
  Phone,
  Signal,
  Smile,
  Video,
  Wifi,
} from "lucide-react"
import { Logo } from "@/components/brand/logo"
import { mediaSrc, thumbSrc } from "@/lib/media-url"
import { listStickers } from "@/lib/stickers"
import type { Sticker } from "@/lib/types"

/** Carrega figurinhas reais da galeria para a conversa de exemplo. */
export async function GroupChatWithStickers() {
  const result = await listStickers()
  return <GroupChat stickers={result.stickers.slice(0, 2)} />
}

/**
 * Conversa de grupo de exemplo, no estilo das telas do site do WhatsApp: aparelho branco, fundo com
 * rabiscos e uma figurinha "saindo" da tela. Decorativa: nomes e mensagens são fictícios; as figurinhas
 * vêm da galeria quando há.
 */
export function GroupChat({ stickers = [] }: { stickers?: Sticker[] }) {
  return (
    <div className="relative mx-auto w-full max-w-[19.5rem]" aria-hidden="true">
      <div className="overflow-hidden rounded-[2.25rem] bg-white shadow-[0_32px_64px_-28px_rgba(17,27,33,0.35)] ring-1 ring-black/5">
        <div className="flex items-center justify-between px-5 pt-3 pb-1 text-[12px] font-semibold text-[#111B21]">
          <span>21:16</span>
          <span className="flex items-center gap-1">
            <Wifi className="size-3.5" strokeWidth={2.5} />
            <Signal className="size-3.5" strokeWidth={2.5} />
            <BatteryFull className="size-4" strokeWidth={2.5} />
          </span>
        </div>

        <header className="flex items-center gap-2 border-b border-black/5 px-3 pt-1 pb-2.5 text-[#111B21]">
          <ArrowLeft className="size-5 shrink-0" />
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#FFD279] to-[#FF8A5B] text-lg">
            😂
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[14px] font-semibold">Turma do meme</p>
            <p className="truncate text-[11px] text-[#667781]">Ana, Bia, Caio, Rafa…</p>
          </div>
          <Video className="size-5 shrink-0" />
          <Phone className="ml-2 size-[18px] shrink-0" />
          <EllipsisVertical className="ml-1 size-5 shrink-0" />
        </header>

        <div className="wa-wallpaper flex flex-col gap-1.5 px-3 pt-3 pb-36">
          <OutgoingSticker sticker={stickers[0]} time="21:14" />
          <Reaction align="end">😂 ❤️ 3</Reaction>
          <Incoming name="Ana" color="#C4262B" time="21:15" reaction="🤣 3">
            Socorro, com som é outro nível
          </Incoming>
          <Incoming name="Bia" color="#A8237A" time="21:16">
            Onde faz essas? 👀
          </Incoming>
        </div>

        <footer className="wa-wallpaper flex items-center gap-1.5 px-2 pb-2">
          <div className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-white px-3 text-[#54656F] shadow-sm">
            <Smile className="size-5 shrink-0" />
            <span className="flex-1 truncate text-[15px] text-[#5E6E78]">
              <span className="mr-0.5 inline-block h-4 w-px translate-y-0.5 bg-[#1DAA61]" />
              Mensagem
            </span>
            <Paperclip className="size-5 shrink-0" />
            <Camera className="size-5 shrink-0" />
          </div>
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#1DAA61] text-white">
            <Mic className="size-5" />
          </span>
        </footer>
        <div className="wa-wallpaper pb-2">
          <span className="mx-auto block h-1 w-24 rounded-full bg-[#111B21]/80" />
        </div>
      </div>

      <FloatingSticker sticker={stickers[1]} />
    </div>
  )
}

function Incoming({
  name,
  color,
  time,
  reaction,
  children,
}: {
  name: string
  color: string
  time: string
  reaction?: string
  children: string
}) {
  return (
    <div className="self-start">
      <div className="max-w-[15rem] rounded-lg rounded-tl-none bg-white px-2.5 pt-1.5 pb-1.5 shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
        <p className="text-[12px] font-semibold" style={{ color }}>
          {name}
        </p>
        <p className="text-[14px] leading-snug text-[#111B21]">
          {children}
          <span className="float-right mt-1.5 ml-3 text-[10px] text-[#667781]">{time}</span>
        </p>
      </div>
      {reaction ? <Reaction align="start">{reaction}</Reaction> : null}
    </div>
  )
}

function Reaction({ align, children }: { align: "start" | "end"; children: string }) {
  return (
    <span
      className={`-mt-2 inline-flex w-fit items-center gap-0.5 rounded-full bg-white px-1.5 py-0.5 text-[11px] text-[#54656F] shadow-[0_1px_2px_rgba(11,20,26,0.18)] ring-2 ring-[#EFEAE2] ${
        align === "end" ? "mr-3 self-end" : "ml-2"
      }`}
    >
      {children}
    </span>
  )
}

function StickerMedia({ sticker, className }: { sticker?: Sticker; className: string }) {
  if (!sticker) {
    return (
      <div className={`grid place-items-center bg-white/70 ${className}`}>
        <Logo className="size-16" />
      </div>
    )
  }
  return (
    <video
      src={mediaSrc(sticker.videoUrl)}
      poster={thumbSrc(sticker.thumbnailUrl, 256)}
      autoPlay
      muted
      loop
      playsInline
      preload="metadata"
      tabIndex={-1}
      className={`object-cover ${className}`}
    />
  )
}

/** Figurinha enviada: sem balão, como o WhatsApp mostra figurinhas. */
function OutgoingSticker({ sticker, time }: { sticker?: Sticker; time: string }) {
  return (
    <div className="relative self-end">
      <StickerMedia sticker={sticker} className="size-36 rounded-2xl" />
      <span className="absolute top-1.5 left-1.5 grid size-6 place-items-center rounded-full bg-black/50 text-[11px]">
        🔊
      </span>
      <span className="absolute right-1.5 bottom-1.5 inline-flex items-center gap-0.5 rounded-full bg-black/45 px-1.5 py-0.5 text-[10px] text-white">
        {time}
        <CheckCheck className="size-3 text-[#53BDEB]" />
      </span>
    </div>
  )
}

/** Figurinha "recortada" que sai da tela, como o adesivo do mockup do site do WhatsApp. */
function FloatingSticker({ sticker }: { sticker?: Sticker }) {
  return (
    <div className="absolute bottom-[4.75rem] -left-4 -rotate-6 sm:-left-12">
      <div className="rounded-[1.75rem] bg-white p-1.5 shadow-[0_16px_32px_-12px_rgba(17,27,33,0.45)]">
        <StickerMedia sticker={sticker} className="size-28 rounded-[1.4rem]" />
      </div>
      <span className="absolute -top-2 -right-2 grid size-8 place-items-center rounded-full bg-[#25D366] text-sm shadow-md">
        🔊
      </span>
    </div>
  )
}
