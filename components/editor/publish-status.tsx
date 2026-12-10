"use client"

import Link from "next/link"
import { WhatsappConfirmHint } from "@/components/account/whatsapp-confirm-hint"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { ClapIcon } from "@/components/icons/clap"
import { CircleAlertIcon, CompassIcon } from "@/components/icons/custom"
import { DownloadIcon } from "@/components/icons/download"
import { Spinner } from "@/components/icons/spinner"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { CreditPriceLine, useBotRequest } from "@/components/credits/create-quota"
import { SaveToPack } from "@/components/packs/save-to-pack"
import { useBotDown, useBotNumber } from "@/hooks/use-bot-down"
import { track } from "@/lib/analytics"
import { soundStickerChatHref } from "@/lib/whatsapp-bot"

export type PublishState =
  | { status: "idle" }
  | { status: "publishing"; progress: number }
  | { status: "published"; id: string }
  | { status: "queued"; draftId: string }
  | { status: "unavailable"; message: string }
  | { status: "failed"; message: string }

/** Status da publicação no feed, com o envio em porcentagem e o que muda quando termina. */
export function PublishStatus({
  state,
  isPrivate,
  signedIn,
  onRetry,
}: {
  state: PublishState
  isPrivate: boolean
  signedIn: boolean
  onRetry: () => void
}) {
  if (state.status === "idle") return null
  if (state.status === "publishing") {
    const sending = state.progress < 1
    const percent = Math.round(state.progress * 100)
    return (
      <div data-testid="publish-status" aria-live="polite" className="rounded-2xl bg-white p-4 ring-1 ring-[#111B21]/8">
        <div className="flex items-center gap-2.5">
          <Spinner className="text-[#008069]" />
          <p className="flex-1 text-sm font-semibold">
            {isPrivate
              ? sending
                ? "Enviando a figurinha…"
                : "Quase lá, salvando…"
              : sending
                ? "Publicando no feed…"
                : "Quase lá, salvando no feed…"}
          </p>
          {sending && percent > 0 ? <span className="text-sm text-[#111B21]/60 tabular-nums">{percent}%</span> : null}
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#111B21]/8">
          <div
            className={`h-full rounded-full bg-[#25D366] transition-[width] duration-300 ${sending ? "" : "animate-pulse"}`}
            style={{ width: `${Math.max(4, percent)}%` }}
          />
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[#111B21]/60">
          Assim que {isPrivate ? "salvar" : "publicar"}, o botão do WhatsApp libera.
        </p>
      </div>
    )
  }
  if (state.status === "published") {
    return (
      <div
        data-testid="publish-status"
        aria-live="polite"
        className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-[#E6FFDA] p-4 text-[#103928]"
      >
        <AnimatedIcon icon={ClapIcon} autoplay className="text-[#008069]" />
        <p className="flex-1 text-sm font-semibold">
          {isPrivate ? "Salva como privada. Não aparece no feed." : "Publicada. Já está no feed."}
        </p>
        <SaveToPack
          stickerId={state.id}
          title="Sua figurinha"
          trigger={
            <button type="button" className="text-sm font-semibold text-[#008069] underline-offset-4 hover:underline">
              Salvar no pacote
            </button>
          }
        />
        {signedIn ? (
          <Link href="/figurinhas" className="text-sm font-semibold text-[#008069] underline-offset-4 hover:underline">
            Minhas figurinhas
          </Link>
        ) : null}
        {isPrivate ? null : (
          <Link href={`/feed/${state.id}`} className="text-sm font-semibold text-[#008069] underline-offset-4 hover:underline">
            Ver
          </Link>
        )}
      </div>
    )
  }
  if (state.status === "queued") {
    return (
      <div
        data-testid="publish-status"
        aria-live="polite"
        className="flex items-start gap-2.5 rounded-2xl bg-white p-4 text-sm leading-relaxed ring-1 ring-[#111B21]/8"
      >
        <AnimatedIcon icon={CircleAlertIcon} autoplay className="mt-0.5 text-[#008069]" />
        <p className="flex-1">
          Sem internet. A figurinha ficou guardada neste aparelho e será {isPrivate ? "salva" : "publicada"} quando a
          conexão voltar e o app estiver aberto.
        </p>
      </div>
    )
  }
  return (
    <div
      data-testid="publish-status"
      role="alert"
      className={`flex items-start gap-2.5 rounded-2xl p-4 ${
        state.status === "failed" ? "bg-[#FDECEC] text-[#7a1717]" : "bg-white text-[#111B21] ring-1 ring-[#111B21]/8"
      }`}
    >
      <AnimatedIcon icon={CircleAlertIcon} autoplay className="mt-0.5" />
      <p className="flex-1 text-sm leading-relaxed">{state.message}</p>
      {state.status === "failed" ? (
        <button type="button" onClick={onRetry} className="shrink-0 text-sm font-semibold underline underline-offset-4">
          Tentar de novo
        </button>
      ) : null}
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
}: {
  publish: PublishState
  downloadHref: string
  comSelo: boolean
}) {
  const botDown = useBotDown()
  const botNumber = useBotNumber()
  const request = useBotRequest({
    stickerId: publish.status === "published" ? publish.id : null,
    number: botNumber,
    lugar: "criar",
    downloadHref,
    onOpen: () => track("bot_pedido_aberto", { lugar: "criar", com_selo: comSelo }),
  })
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
        <p className="text-center text-sm text-[#111B21]/65">
          Abre a conversa com a mensagem pronta. Envie e a figurinha chega com som.
        </p>
        <CreditPriceLine lugar="criar" />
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
        onClick={() => track("mp4_baixado", { botao: "baixar", com_selo: comSelo })}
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

/** Selo sobre o vídeo pronto: no celular, o quadro de status fica abaixo da dobra. */
export function PublishChip({ state, isPrivate }: { state: PublishState; isPrivate: boolean }) {
  if (state.status !== "publishing" && state.status !== "published") return null
  const done = state.status === "published"
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold shadow-md backdrop-blur-md ${
        done ? "bg-[#25D366] text-[#111B21]" : "bg-black/55 text-white"
      }`}
    >
      {done ? (
        <>
          <AnimatedIcon icon={CompassIcon} size={16} autoplay />
          {isPrivate ? "Privada" : "No feed"}
        </>
      ) : (
        <>
          <Spinner size={16} />
          {isPrivate ? "Salvando" : "Publicando"}
          {state.progress > 0 && state.progress < 1 ? ` ${Math.round(state.progress * 100)}%` : "…"}
        </>
      )}
    </span>
  )
}
