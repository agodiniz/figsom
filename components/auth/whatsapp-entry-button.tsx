"use client"

import { useRouter } from "next/navigation"
import { useCallback, useState } from "react"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { WhatsappEntrySheet } from "@/components/auth/whatsapp-entry"

/** "Continuar com WhatsApp" acima do formulário de e-mail, em /entrar e /cadastro. */
export function WhatsappEntryButton({ destination }: { destination: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const done = useCallback(() => {
    router.replace(destination)
    router.refresh()
  }, [router, destination])

  return (
    <div className="mb-5 grid gap-4">
      <button
        type="button"
        data-testid="whatsapp-entry-button"
        onClick={() => setOpen(true)}
        className="inline-flex h-14 w-full touch-manipulation items-center justify-center gap-2.5 rounded-full bg-[#25D366] px-5 text-base font-bold text-[#103928] outline-none hover:bg-[#1ebe5d] focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
      >
        <WhatsappIcon className="size-6" />
        Continuar com WhatsApp
      </button>
      <div className="flex items-center gap-3 text-sm text-[#111B21]/50" aria-hidden="true">
        <span className="h-px flex-1 bg-[#111B21]/10" />
        ou com e-mail
        <span className="h-px flex-1 bg-[#111B21]/10" />
      </div>
      <WhatsappEntrySheet open={open} onOpenChange={setOpen} returnTo={destination} place="login" onSignedIn={done} />
    </div>
  )
}
