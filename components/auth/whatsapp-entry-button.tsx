"use client"

import Link from "next/link"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { Button } from "@/components/ui/button"
import { saveSignupContext, signupHref } from "@/lib/whatsapp-signup"

/** "Continuar com WhatsApp" acima do formulário de e-mail, em /entrar e /cadastro: leva à tela do número. */
export function WhatsappEntryButton({
  destination,
  place = "login",
  divider = true,
  label = "Continuar com WhatsApp",
  phone,
}: {
  destination: string
  place?: string
  /** O "ou com e-mail" embaixo, quando o formulário de e-mail vem logo depois. */
  divider?: boolean
  label?: string
  /** Número já conhecido, para vir preenchido. */
  phone?: string
}) {
  return (
    <div className={divider ? "mb-5 grid gap-4" : "grid"}>
      <Button asChild data-testid="whatsapp-entry-button" className="h-12 w-full text-base">
        <Link
          href={signupHref({ returnTo: destination, place, phone })}
          onClick={() => saveSignupContext({ returnTo: destination, stickerId: null, claim: null, place })}
        >
          <WhatsappIcon className="size-5" />
          {label}
        </Link>
      </Button>
      {divider ? (
        <div className="flex items-center gap-3 text-sm text-[#111B21]/50" aria-hidden="true">
          <span className="h-px flex-1 bg-[#111B21]/10" />
          ou com e-mail
          <span className="h-px flex-1 bg-[#111B21]/10" />
        </div>
      ) : null}
    </div>
  )
}
