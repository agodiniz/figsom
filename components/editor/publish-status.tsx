"use client"

import { Check, Lock, WifiOff } from "lucide-react"
import { useRef } from "react"
import { WhatsappConfirmHint } from "@/components/account/whatsapp-confirm-hint"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { CircleAlertIcon } from "@/components/icons/custom"
import { DownloadIcon } from "@/components/icons/download"
import { Spinner } from "@/components/icons/spinner"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { useBotRequest } from "@/components/credits/create-quota"
import { useResumeSend } from "@/components/share/resume-send"
import { useBotDown, useBotNumber } from "@/hooks/use-bot-down"
import { track } from "@/lib/analytics"
import { readyStickerPath } from "@/lib/resume-send"
import { soundStickerChatHref } from "@/lib/whatsapp-bot"

export type PublishState =
  | { status: "idle" }
  | { status: "publishing"; progress: number }
  | { status: "published"; id: string; claim?: string }
  | { status: "queued"; draftId: string }
  | { status: "unavailable"; message: string }
  | { status: "failed"; message: string }

/**
 * Status da publicação logo abaixo do nome. Enviando e pronta são uma linha só; falha, sem
 * publicação e sem internet viram um aviso, porque mudam o que o botão principal faz.
 */
export function PublishStatus({
  state,
  isPrivate,
  onRetry,
}: {
  state: PublishState
  isPrivate: boolean
  onRetry: () => void
}) {
  if (state.status === "idle") return null
  if (state.status === "publishing") {
    const sending = state.progress < 1
    const percent = Math.round(state.progress * 100)
    const label = isPrivate ? (sending ? "Salvando" : "Quase lá, salvando") : sending ? "Publicando no feed" : "Quase lá, salvando no feed"
    return (
      <div data-testid="publish-status" aria-live="polite" className="grid gap-2">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-[#008069]">
          <Spinner size={14} />
          {label}…{sending && percent > 0 ? <span className="tabular-nums"> {percent}%</span> : null}
        </p>
        <div className="h-1 overflow-hidden rounded-full bg-[#111B21]/8">
          <div
            className={`h-full rounded-full bg-[#25D366] transition-[width] duration-300 ${sending ? "" : "animate-pulse"}`}
            style={{ width: `${Math.max(4, percent)}%` }}
          />
        </div>
      </div>
    )
  }
  if (state.status === "published") {
    return (
      <p data-testid="publish-status" aria-live="polite" className="flex items-center gap-1.5 text-sm font-semibold text-[#008069]">
        {isPrivate ? <Lock size={15} aria-hidden="true" /> : <Check size={15} aria-hidden="true" />}
        {isPrivate ? "Salva como privada. Não aparece no feed." : "Publicada. Já está no feed."}
      </p>
    )
  }
  if (state.status === "queued") {
    return (
      <div
        data-testid="publish-status"
        aria-live="polite"
        className="flex items-start gap-2.5 rounded-2xl bg-[#FFF4D6] p-3.5 text-sm leading-relaxed text-[#6B4A00]"
      >
        <WifiOff size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
        <p className="flex-1">
          Sem internet. A figurinha ficou guardada neste aparelho e será {isPrivate ? "salva" : "publicada"} quando a
          conexão voltar e o app estiver aberto.
        </p>
      </div>
    )
  }
  const failed = state.status === "failed"
  return (
    <div
      data-testid="publish-status"
      role="alert"
      className={`flex items-start gap-2.5 rounded-2xl p-3.5 text-sm leading-relaxed ${
        failed ? "bg-[#FDECEC] text-[#9b1c1c]" : "bg-white text-[#111B21] ring-1 ring-[#111B21]/8"
      }`}
    >
      <AnimatedIcon icon={CircleAlertIcon} size={16} autoplay className="mt-0.5 shrink-0" />
      <div className="flex-1">
        <p>{state.message}</p>
        {failed ? (
          <button type="button" onClick={onRetry} className="mt-1.5 font-semibold underline-offset-4 hover:underline">
            Tentar de novo
          </button>
        ) : null}
      </div>
    </div>
  )
}

/**
 * Uma ação só: receber a figurinha com som pelo nosso número. Sem publicação ou sem número
 * configurado, o arquivo é baixado, para a figurinha não se perder.
 */
export function ReceiveAction({
  publish,
  downloadHref,
  comSelo,
  resume = false,
}: {
  publish: PublishState
  downloadHref: string
  comSelo: boolean
  /** A figurinha pronta reaberta depois do login (/criar?pronta=<id>&receber=1): o envio continua sozinho. */
  resume?: boolean
}) {
  const botDown = useBotDown()
  const botNumber = useBotNumber()
  const link = useRef<HTMLAnchorElement>(null)
  const publishedId = publish.status === "published" ? publish.id : null
  const request = useBotRequest({
    stickerId: publishedId,
    number: botNumber,
    lugar: "criar",
    downloadHref,
    claim: publish.status === "published" ? publish.claim : null,
    // Quem entra pelo link em outro navegador volta para esta figurinha pronta, não para o feed.
    returnTo: publishedId ? readyStickerPath(publishedId) : undefined,
    onOpen: () => track("bot_pedido_aberto", { lugar: "criar", com_selo: comSelo }),
  })
  useResumeSend(
    (auto) => {
      track("envio_retomado", { lugar: "criar", automatico: auto })
      link.current?.focus()
      if (auto) link.current?.click()
    },
    resume && Boolean(publishedId) && !botDown,
  )
  const primary =
    "inline-flex h-14 w-full touch-manipulation items-center justify-center gap-2.5 rounded-full bg-[#25D366] px-5 text-base font-semibold text-[#111B21] transition-colors hover:bg-[#1ebe5d]"
  if (publish.status === "idle" || publish.status === "publishing") {
    return (
      <button type="button" disabled data-testid="receive-pending" className={`${primary} cursor-wait opacity-60`}>
        <Spinner />
        Preparando para o WhatsApp…
      </button>
    )
  }
  const botHref = publish.status === "published" && !botDown ? soundStickerChatHref(publish.id, botNumber) : null
  if (botHref) {
    return (
      <div className="grid gap-2">
        <a
          ref={link}
          href={botHref}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="receive-sound-sticker"
          className={primary}
          onClick={request.onClick}
        >
          <WhatsappIcon className="size-6" />
          Receber no WhatsApp
        </a>
        {request.sheet}
        <WhatsappConfirmHint />
      </div>
    )
  }
  return (
    <div className="grid gap-2">
      <a
        data-testid="download-sticker"
        href={downloadHref}
        download="figurinha-com-audio-whatsapp.mp4"
        className={primary}
        onClick={() => track("mp4_baixado", { botao: "baixar", com_selo: comSelo, com_marca: comSelo })}
      >
        <AnimatedIcon icon={DownloadIcon} />
        Baixar figurinha
      </a>
      {botDown ? (
        <p data-testid="bot-down-hint" className="text-center text-sm text-[#111B21]/65">
          Nosso número do WhatsApp está fora do ar. Baixe agora; quando ele voltar, dá para receber com som
          {publish.status === "published" ? " a partir da figurinha salva." : "."}
        </p>
      ) : null}
    </div>
  )
}
