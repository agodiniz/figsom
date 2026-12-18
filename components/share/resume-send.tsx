"use client"

import { useEffect, useRef, useState } from "react"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { CreditPriceLine, useBotRequest, useCreateQuota } from "@/components/credits/create-quota"
import { ResponsiveSheet } from "@/components/ui/responsive-sheet"
import { useBotDown, useBotNumber } from "@/hooks/use-bot-down"
import { track } from "@/lib/analytics"
import { clearResumeSend, wantsResumeSend } from "@/lib/resume-send"
import { soundStickerChatHref } from "@/lib/whatsapp-bot"

/** Sem o saldo da conta até aqui, o envio segue assim mesmo: o bot confere a cota do outro lado. */
const WAIT_QUOTA_MS = 2500

/**
 * Continua o envio de quem voltou do login com `?receber=1` (lib/resume-send.ts). Espera a sessão chegar, tira o
 * pedido do endereço e chama `onResume` uma vez. `auto` diz se o navegador ainda deixa abrir o WhatsApp sem outro
 * toque: vale logo depois do "Entrar" da página do link, que troca de tela sem recarregar.
 */
export function useResumeSend(onResume: (auto: boolean) => void, enabled = true) {
  const { quota, signedIn } = useCreateQuota()
  const done = useRef(false)
  const callback = useRef(onResume)
  const [waited, setWaited] = useState(false)
  useEffect(() => {
    callback.current = onResume
  })

  useEffect(() => {
    if (!enabled || !signedIn || waited) return
    const timer = window.setTimeout(() => setWaited(true), WAIT_QUOTA_MS)
    return () => window.clearTimeout(timer)
  }, [enabled, signedIn, waited])

  useEffect(() => {
    if (!enabled || done.current || !wantsResumeSend()) return
    // A sessão não veio (o link abriu em outro navegador e esta aba ficou sem conta): só limpa o endereço.
    if (quota.kind === "guest") {
      done.current = true
      clearResumeSend()
      return
    }
    if (!signedIn || (quota.kind === "unknown" && !waited)) return
    done.current = true
    clearResumeSend()
    const auto = typeof navigator !== "undefined" && navigator.userActivation?.isActive === true
    // Depois da pintura: o link do WhatsApp precisa estar na página para o clique.
    window.requestAnimationFrame(() => callback.current(auto))
  }, [enabled, quota.kind, signedIn, waited])
}

/**
 * Na página da figurinha (/feed/<id>): ao voltar do login, a folha "Receber no WhatsApp" já abre por cima, e o
 * WhatsApp abre sozinho quando o navegador deixa. Senão, o botão fica na frente, sem procurar.
 */
export function ResumeSendSheet({ stickerId, title }: { stickerId: string; title: string }) {
  const botDown = useBotDown()
  const botNumber = useBotNumber()
  const [open, setOpen] = useState(false)
  const auto = useRef(false)
  const link = useRef<HTMLAnchorElement>(null)
  const request = useBotRequest({
    stickerId,
    number: botNumber,
    lugar: "retomada",
    onOpen: () => {
      track("bot_pedido_aberto", { lugar: "retomada" })
      window.setTimeout(() => setOpen(false), 0)
    },
  })
  const href = botDown ? null : soundStickerChatHref(stickerId, botNumber)

  useResumeSend((canOpen) => {
    track("envio_retomado", { lugar: "feed", automatico: canOpen && Boolean(href) })
    auto.current = canOpen
    setOpen(true)
  }, Boolean(href))

  // A folha monta o link só depois de abrir.
  useEffect(() => {
    if (!open || !auto.current) return
    auto.current = false
    window.requestAnimationFrame(() => link.current?.click())
  }, [open])

  if (!href) return null
  return (
    <>
      <ResponsiveSheet
        open={open}
        onOpenChange={setOpen}
        title="Conta pronta"
        description={`Agora é só receber ${title ? `"${title}"` : "a figurinha"} no seu WhatsApp.`}
        aboveWatch
      >
        <div className="grid gap-2" data-testid="resume-send">
          <a
            ref={link}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="resume-send-link"
            onClick={request.onClick}
            className="inline-flex h-14 w-full touch-manipulation items-center justify-center gap-2.5 rounded-full bg-[#25D366] px-5 text-base font-bold text-[#103928] hover:bg-[#1ebe5d]"
          >
            <WhatsappIcon className="size-6" />
            Receber no WhatsApp
          </a>
          <CreditPriceLine lugar="retomada" />
        </div>
      </ResponsiveSheet>
      {request.sheet}
    </>
  )
}
