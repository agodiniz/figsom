"use client"

import { useNeedsPhoneConfirm } from "@/hooks/use-phone-status"
import { openConfirmPrompt } from "@/lib/phone-status"
import { cn } from "@/lib/utils"

/** Linha perto dos botões que mandam para o bot: sem confirmar o número, a conta não está ativada lá. */
export function WhatsappConfirmHint({ className }: { className?: string }) {
  const needed = useNeedsPhoneConfirm()
  if (!needed) return null
  return (
    <p data-testid="whatsapp-confirm-hint" className={cn("rounded-2xl bg-[#FFF3D6] px-3 py-2 text-sm leading-relaxed text-[#5c3d00]", className)}>
      Sua conta ainda não está ativada no WhatsApp.{" "}
      <button type="button" onClick={openConfirmPrompt} className="font-bold underline underline-offset-2">
        Ativar agora
      </button>
    </p>
  )
}
