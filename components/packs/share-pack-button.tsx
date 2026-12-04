"use client"

import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { Button } from "@/components/ui/button"
import { track } from "@/lib/analytics"
import { withInviteCode } from "@/lib/invite-link"

/**
 * Manda o link do pacote para o grupo. Quem abre vê o pacote com o nome de quem fez e recebe tudo pelo bot. O link
 * leva o código de convite de quem compartilha, como os links de figurinha (lib/invite-link.ts).
 */
export function SharePackButton({ id, name }: { id: string; name: string }) {
  function share() {
    const url = withInviteCode(`${location.origin}/pacotes/${id}`)
    const text = `Fiz o pacote ${name} de figurinhas com som. Abre aí:`
    track("pacote_compartilhado", {})
    if (typeof navigator.share === "function") {
      navigator.share({ title: name, text, url }).catch(() => undefined)
      return
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, "_blank", "noopener,noreferrer")
  }

  return (
    <Button type="button" variant="outline" className="h-12 px-5 text-base" onClick={share} data-testid="share-pack">
      <WhatsappIcon className="size-5" />
      Mandar no grupo
    </Button>
  )
}
