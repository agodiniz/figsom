"use client"

import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { Button } from "@/components/ui/button"
import { useBotDown, useBotNumber } from "@/hooks/use-bot-down"
import { packChatHref } from "@/lib/whatsapp-bot"

/** Pacote aberto pelo link de outra pessoa: nome, quem fez e receber tudo pelo bot. Sem renomear nem apagar. */
export function PublicPackHeader({
  id,
  name,
  ownerName,
  count,
}: {
  id: string
  name: string
  ownerName: string
  count: number
}) {
  const botDown = useBotDown()
  const botNumber = useBotNumber()
  const href = botDown ? null : packChatHref(id, name, botNumber)

  return (
    <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-end" data-testid="public-pack">
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold tracking-wider text-[#111B21]/60 uppercase">Pacote do grupo</p>
        <h1 className="mt-1 truncate text-3xl font-bold tracking-tight sm:text-4xl">{name}</h1>
        <p className="mt-1 text-[#111B21]/65">
          por {ownerName} · {count === 1 ? "1 figurinha" : `${count} figurinhas`} com som
        </p>
      </div>
      {href ? (
        <Button asChild className="h-12 px-5 text-base">
          <a href={href} target="_blank" rel="noopener noreferrer" data-testid="send-pack">
            <WhatsappIcon className="size-5" />
            Receber o pacote no WhatsApp
          </a>
        </Button>
      ) : botDown ? (
        <p className="text-sm text-[#5c3d00]">Nosso número do WhatsApp está fora do ar. O envio do pacote volta junto com ele.</p>
      ) : null}
    </div>
  )
}
