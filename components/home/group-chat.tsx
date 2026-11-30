import { ArrowLeft, CheckCheck, Mic, MoreVertical, Phone, Plus, Smile, Sticker as StickerIcon, Video } from "lucide-react"
import { Logo } from "@/components/brand/logo"
import { mediaPath } from "@/lib/media-url"
import { listStickers } from "@/lib/stickers"
import type { Sticker } from "@/lib/types"

/** Carrega figurinhas reais da galeria para a conversa de exemplo. */
export async function GroupChatWithStickers() {
  const result = await listStickers()
  return <GroupChat stickers={result.stickers.slice(0, 2)} />
}

/**
 * Ilustração de um grupo recebendo figurinhas com áudio, no layout de uma conversa de celular.
 * Decorativa: nomes e mensagens são fictícios; as figurinhas vêm da galeria quando há.
 */
export function GroupChat({ stickers = [] }: { stickers?: Sticker[] }) {
  return (
    <div className="relative mx-auto w-full max-w-[20rem]" aria-hidden="true">
      <div className="absolute -inset-6 -z-10 rounded-[3rem] bg-[#E6FFDA]" />
      <div className="rounded-[2.75rem] bg-[#111B21] p-2 shadow-[0_30px_60px_-30px_rgba(16,57,40,0.6)]">
        <div className="relative overflow-hidden rounded-[2.25rem] bg-[#EFEAE2]">
          <StatusBar />
          <header className="flex items-center gap-2 bg-[#F0F2F5] px-2 pb-2 text-[#111B21]">
            <ArrowLeft className="size-5 shrink-0 text-[#111B21]/80" />
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#DFE5E7] text-sm font-bold text-[#54656F]">
              TM
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-[15px] font-semibold">Turma do meme 🔊</p>
              <p className="truncate text-[11px] text-[#667781]">Ana, Bia, Caio, Você</p>
            </div>
            <Video className="size-5 shrink-0 text-[#111B21]/70" />
            <Phone className="size-[18px] shrink-0 text-[#111B21]/70" />
            <MoreVertical className="size-5 shrink-0 text-[#111B21]/70" />
          </header>

          <div className="wa-wallpaper flex flex-col gap-1.5 px-2.5 py-3">
            <p className="mx-auto rounded-lg bg-white/90 px-2.5 py-1 text-[11px] font-medium text-[#54656F] shadow-sm">
              Hoje
            </p>
            <Incoming name="Ana" color="#C2185B" time="21:14">
              alguém tem figurinha pra isso? 😂
            </Incoming>
            <StickerMessage sticker={stickers[0]} name="Bia" color="#1F7AEC" time="21:14" />
            <Outgoing time="21:15">KKKKKKK com som é outro nível</Outgoing>
            <StickerMessage sticker={stickers[1]} mine time="21:15" />
            <Incoming name="Caio" color="#0D8F6F" time="21:16">
              onde faz essas? quero 👀
            </Incoming>
          </div>

          <footer className="flex items-center gap-1.5 bg-[#EFEAE2] px-2 pt-1 pb-4">
            <div className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full bg-white px-3 text-[#8696A0] shadow-sm">
              <Smile className="size-5 shrink-0" />
              <span className="flex-1 truncate text-sm">Mensagem</span>
              <StickerIcon className="size-5 shrink-0" />
              <Plus className="size-5 shrink-0" />
            </div>
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#1DAA61] text-white">
              <Mic className="size-5" />
            </span>
          </footer>
        </div>
      </div>
    </div>
  )
}

function StatusBar() {
  return (
    <div className="flex items-center justify-between bg-[#F0F2F5] px-6 pt-3 pb-1.5 text-[11px] font-semibold text-[#111B21]">
      <span>21:16</span>
      <span className="h-4 w-16 rounded-full bg-[#111B21]" />
      <span className="flex items-center gap-1">
        <span className="h-2 w-3 rounded-[2px] bg-[#111B21]/80" />
        <span className="h-2.5 w-5 rounded-[3px] border border-[#111B21]/80" />
      </span>
    </div>
  )
}

function Incoming({ name, color, time, children }: { name: string; color: string; time: string; children: string }) {
  return (
    <div className="max-w-[82%] self-start rounded-lg rounded-tl-none bg-white px-2 pt-1 pb-1.5 shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
      <p className="text-[12px] font-semibold" style={{ color }}>
        {name}
      </p>
      <p className="text-[13px] leading-snug text-[#111B21]">
        {children}
        <span className="float-right mt-1.5 ml-2 text-[10px] text-[#667781]">{time}</span>
      </p>
    </div>
  )
}

function Outgoing({ time, children }: { time: string; children: string }) {
  return (
    <div className="max-w-[82%] self-end rounded-lg rounded-tr-none bg-[#D9FDD3] px-2 pt-1.5 pb-1.5 shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
      <p className="text-[13px] leading-snug text-[#111B21]">
        {children}
        <span className="float-right mt-1.5 ml-2 inline-flex items-center gap-0.5 text-[10px] text-[#667781]">
          {time}
          <CheckCheck className="size-3.5 text-[#53BDEB]" />
        </span>
      </p>
    </div>
  )
}

function StickerMessage({
  sticker,
  name,
  color,
  mine = false,
  time,
}: {
  sticker?: Sticker
  name?: string
  color?: string
  mine?: boolean
  time: string
}) {
  return (
    <div className={mine ? "self-end" : "self-start"}>
      {name ? (
        <p className="mb-0.5 text-[12px] font-semibold" style={{ color }}>
          {name}
        </p>
      ) : null}
      <div className="relative size-28 overflow-hidden rounded-xl">
        {sticker ? (
          <video
            src={mediaPath(sticker.videoUrl)}
            poster={mediaPath(sticker.thumbnailUrl)}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            tabIndex={-1}
            className="size-full object-cover"
          />
        ) : (
          <div className="grid size-full place-items-center bg-white/60">
            <Logo className="size-16" />
          </div>
        )}
        <span className="absolute top-1 left-1 grid size-6 place-items-center rounded-full bg-black/55 text-[11px] text-white">
          🔊
        </span>
        <span className="absolute right-1 bottom-1 inline-flex items-center gap-0.5 rounded-full bg-black/45 px-1.5 py-0.5 text-[10px] text-white">
          {time}
          {mine ? <CheckCheck className="size-3 text-[#53BDEB]" /> : null}
        </span>
      </div>
    </div>
  )
}
