"use client"

import type { ReactNode } from "react"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { SendDialog } from "@/components/gallery/sticker-card"
import { FlagIcon, ReportButton } from "@/components/gallery/report-sticker"
import { CommentsButton } from "@/components/feed/comments"
import { useFeedSpot } from "@/components/feed/feed-spot"
import { ReactionButton } from "@/components/feed/reactions"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { BookmarkPlusIcon } from "@/components/icons/bookmark-plus"
import { SendIcon } from "@/components/icons/send"
import { SaveToPack } from "@/components/packs/save-to-pack"
import { useBotDown, useBotNumber } from "@/hooks/use-bot-down"
import { trackFeed } from "@/lib/analytics"
import { shareSticker } from "@/lib/share-sticker"
import { soundStickerChatHref } from "@/lib/whatsapp-bot"
import { useBotRequest } from "@/components/credits/create-quota"
import { isSocialSticker, type Sticker } from "@/lib/types"

type Layout = "rail" | "row"

/**
 * Ações da figurinha no modo Assistir ("rail": coluna à direita, sobre o vídeo escuro) e na prévia do toque longo
 * ("row": linha num cartão claro). WhatsApp é a principal: maior e verde. Reagir vem primeiro, como o coração do
 * TikTok (segurar abre as outras reações), e Comentar logo depois.
 */
export function StickerActions({ sticker, poster, layout }: { sticker: Sticker; poster: string; layout: Layout }) {
  const title = sticker.title || "Figurinha"
  const botDown = useBotDown()
  const botNumber = useBotNumber()
  const spot = useFeedSpot()
  const botHref = botDown ? null : soundStickerChatHref(sticker.id, botNumber)
  const request = useBotRequest({
    stickerId: sticker.id,
    number: botNumber,
    lugar: layout === "rail" ? "assistir" : "previa",
    onOpen: () => trackFeed("feed_figurinha_usada", sticker, spot, { via: "bot" }),
  })
  // Sem o bot, a folha de opções: baixar o MP4, ou mandar o arquivo (criar figurinha, enviar vídeo), ou o bot.
  const onUse = (option: "bot" | "baixar" | "criar_figurinha" | "enviar_video") => {
    if (option === "baixar") trackFeed("feed_figurinha_baixada", sticker, spot)
    else trackFeed("feed_figurinha_usada", sticker, spot, { via: option === "bot" ? "bot" : "download", opcao: option })
  }
  const rail = layout === "rail"
  // Privada ou fora do ar (só quem fez vê): sem reações, comentários nem link, que o servidor recusa ou dá 404.
  const social = isSocialSticker(sticker)
  // A própria figurinha (em "Minhas figurinhas") não tem "Denunciar".
  const reportable = !sticker.isMine
  const columns = 2 + (social ? 3 : 0) + (reportable ? 1 : 0)
  const item = rail ? railItem : rowItem
  const bubble = rail ? railBubble : rowBubble
  const whatsappBubble = `${bubble} ${rail ? "size-14" : ""} !bg-[#25D366] !text-[#103928] shadow-lg shadow-black/20`

  const whatsappContent = (
    <>
      <span className={whatsappBubble}>
        <WhatsappIcon className="size-7 text-[#103928] transition-transform duration-200 group-hover/send:scale-110 group-active/send:scale-95" />
      </span>
      <Caption>WhatsApp</Caption>
    </>
  )

  return (
    <div
      className={rail ? "flex flex-col items-center gap-4" : "relative grid gap-0.5"}
      style={rail ? undefined : { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      data-testid="sticker-actions"
    >
      {social ? (
        <>
          <ReactionButton sticker={sticker} layout={layout} className={item} bubbleClassName={bubble} />
          <CommentsButton
            sticker={sticker}
            poster={poster}
            className={item}
            bubbleClassName={bubble}
            iconSize={rail ? 24 : 20}
            listen
          />
        </>
      ) : null}

      {botHref ? (
        <a
          href={botHref}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="send-sticker"
          aria-label={`Receber ${title} com som no WhatsApp`}
          className={`group/send ${item}`}
          onClick={request.onClick}
        >
          {whatsappContent}
        </a>
      ) : (
        <SendDialog sticker={sticker} title={title} poster={poster} className={item} onUse={onUse}>
          {whatsappContent}
        </SendDialog>
      )}
      {botHref ? request.sheet : null}

      <SaveToPack
        stickerId={sticker.id}
        title={title}
        onSaved={(saved) => trackFeed(saved ? "feed_figurinha_salva" : "feed_figurinha_dessalva", sticker, spot)}
        trigger={
          <button type="button" aria-label={`Salvar ${title} num pacote`} className={item}>
            <span className={bubble}>
              <AnimatedIcon icon={BookmarkPlusIcon} size={rail ? 24 : 20} />
            </span>
            <Caption>Salvar</Caption>
          </button>
        }
      />

      {social ? (
        <button
          type="button"
          onClick={() => {
            trackFeed("feed_compartilhamento_aberto", sticker, spot)
            void shareSticker(sticker.id, title, (canal) =>
              trackFeed("feed_figurinha_compartilhada", sticker, spot, { canal }),
            )
          }}
          aria-label={`Compartilhar o link de ${title}`}
          className={item}
        >
          <span className={bubble}>
            <AnimatedIcon icon={SendIcon} size={rail ? 24 : 20} />
          </span>
          <Caption>Enviar link</Caption>
        </button>
      ) : null}

      {reportable ? (
        <ReportButton stickerId={sticker.id} sticker={sticker} title={title} poster={poster} className={item}>
          <span className={bubble}>
            <FlagIcon className={rail ? "size-5" : "size-[18px]"} />
          </span>
          <Caption>Denunciar</Caption>
        </ReportButton>
      ) : null}
    </div>
  )
}

function Caption({ children }: { children: ReactNode }) {
  return <span className="text-[11px] leading-none font-semibold whitespace-nowrap">{children}</span>
}

const focusRing = "outline-none focus-visible:[&>span:first-child]:ring-4 focus-visible:[&>span:first-child]:ring-[#25D366]"

const railItem = `flex touch-manipulation flex-col items-center gap-1.5 text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.6)] ${focusRing}`

const railBubble =
  "grid size-12 place-items-center rounded-full bg-white/15 text-white ring-1 ring-white/15 backdrop-blur-md transition-transform active:scale-90"

const rowItem = `flex touch-manipulation flex-col items-center gap-1.5 rounded-2xl py-2 text-[#111B21]/80 transition-colors hover:bg-[#111B21]/5 ${focusRing}`

const rowBubble = "grid size-11 place-items-center rounded-full bg-[#111B21]/6 transition-transform active:scale-90"
