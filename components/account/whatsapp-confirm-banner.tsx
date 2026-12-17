"use client"

import { usePathname } from "next/navigation"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { useBotDown } from "@/hooks/use-bot-down"
import { useNeedsPhoneConfirm } from "@/hooks/use-phone-status"
import { botBackActive } from "@/lib/bot-back"
import { openConfirmPrompt } from "@/lib/phone-status"
import { botNumber } from "@/lib/whatsapp-bot"

/** Onde a faixa sobra: login e cadastro, e os Créditos, que já mostram o passo a passo no topo. */
const HIDDEN_PATHS = ["/entrar", "/cadastro", "/esqueci-senha", "/redefinir-senha", "/creditos"]

/**
 * Faixa abaixo do topo, em todo o site, enquanto a conta não está ativada no WhatsApp. Não tem "fechar": sem
 * ativar, o bot não reconhece a conta. O modal da entrada pode ser adiado; esta faixa continua lembrando.
 */
export function WhatsappConfirmBanner() {
  const needed = useNeedsPhoneConfirm()
  const botDown = useBotDown()
  const pathname = usePathname()
  // Com o bot fora do ar, não dá para ativar: a faixa do bot já explica.
  if (!needed || botDown || !botNumber() || HIDDEN_PATHS.includes(pathname)) return null
  return (
    <div role="status" data-testid="whatsapp-confirm-banner" className="border-b border-[#8a5a00]/15 bg-[#FFF3D6] text-[#5c3d00]">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2 text-sm leading-snug">
        <WhatsappIcon className="size-5 shrink-0 text-[#1DAA61]" />
        {botBackActive() ? (
          // Até BOT_BACK_UNTIL: o bot voltou com número novo. Quem tentou ativar no antigo não teve resposta.
          <p className="min-w-0 flex-1">
            <strong>O bot voltou, com número novo.</strong>{" "}
            <span className="hidden sm:inline">Se você tentou ativar sua conta e não teve resposta, tente de novo: agora funciona. Leva uns 10 segundos.</span>
            <span className="sm:hidden">Ative sua conta: agora funciona.</span>
          </p>
        ) : (
          <p className="min-w-0 flex-1">
            <strong>Ative sua conta no WhatsApp.</strong>{" "}
            <span className="hidden sm:inline">Confirme seu número para o bot reconhecer sua conta e ganhe mais grátis por dia. Leva uns 10 segundos.</span>
            <span className="sm:hidden">Confirme o número e ganhe mais grátis.</span>
          </p>
        )}
        <button
          type="button"
          onClick={openConfirmPrompt}
          className="inline-flex h-10 shrink-0 touch-manipulation items-center rounded-full bg-[#25D366] px-4 font-bold text-[#103928] outline-none hover:bg-[#1ebe5d] focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
        >
          Ativar agora
        </button>
      </div>
    </div>
  )
}
