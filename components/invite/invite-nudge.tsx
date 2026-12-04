"use client"

import { AnimatedIcon } from "@/components/icons/animated-icon"
import { SendIcon } from "@/components/icons/send"
import { track } from "@/lib/analytics"
import { useInviteOffer } from "@/lib/invite-link"
import { galleryStickerUrl } from "@/lib/whatsapp-share"

/**
 * Convite logo depois de publicar, quando a pessoa está mais animada: manda a figurinha (ou, se for privada, o link de
 * convite) para um amigo no Zap. Só aparece com conta e com o convite ligado. A recompensa é grátis a mais no dia em
 * que o convite vale, nunca crédito.
 */
export function InviteNudge({ stickerId, isPrivate }: { stickerId: string; isPrivate: boolean }) {
  const offer = useInviteOffer()
  if (!offer || offer.perInvite <= 0) return null

  function send() {
    if (!offer) return
    const link = isPrivate ? `${window.location.origin}/convite/${offer.code}` : galleryStickerUrl(stickerId)
    const gift = offer.accountExtra > 0 ? ` Cria a conta, confirma o Zap e ganha +${offer.accountExtra} grátis por dia.` : ""
    const text = isPrivate
      ? `Faz figurinha com som pro WhatsApp aqui, de graça: ${link}${gift}`
      : `Olha a figurinha com som que eu fiz. Faz a sua de graça: ${link}${gift}`
    track("convite_enviado_whatsapp", { origem: "figurinha_criada" })
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer")
  }

  return (
    <div
      data-testid="invite-nudge"
      className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-white p-4 ring-1 ring-[#111B21]/8"
    >
      <p className="min-w-48 flex-1 text-sm leading-relaxed text-[#111B21]/75">
        <strong className="font-semibold text-[#111B21]">Mostra pra um amigo.</strong> Quando ele criar a conta e fizer a
        primeira figurinha, você ganha <strong className="font-semibold text-[#111B21]">+{offer.perInvite} grátis</strong>{" "}
        naquele dia.
      </p>
      <button
        type="button"
        onClick={send}
        className="inline-flex h-11 items-center gap-2 rounded-full bg-[#25D366] px-5 text-sm font-semibold text-[#103928] transition-colors hover:bg-[#1DAA61]"
      >
        <AnimatedIcon icon={SendIcon} size={16} />
        Mandar no Zap
      </button>
    </div>
  )
}
