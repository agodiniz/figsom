"use client"

import { usePathname } from "next/navigation"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { CircleAlertIcon } from "@/components/icons/custom"
import { useBotDown } from "@/hooks/use-bot-down"

/** Faixa abaixo do topo enquanto o número do WhatsApp está fora do ar. Some sozinha quando ele volta. */
export function BotNotice() {
  const down = useBotDown()
  const pathname = usePathname()
  if (!down || pathname === "/entrar" || pathname === "/cadastro") return null
  return (
    <div
      role="status"
      data-testid="bot-notice"
      className="border-b border-[#8a5a00]/15 bg-[#FFF3D6] text-[#5c3d00]"
    >
      <div className="mx-auto flex max-w-6xl items-start gap-2.5 px-4 py-3 text-sm leading-relaxed">
        <AnimatedIcon icon={CircleAlertIcon} size={18} className="mt-0.5 shrink-0" />
        <p>
          <strong>Nosso número do WhatsApp está fora do ar.</strong> Por enquanto, as figurinhas não chegam por lá. Dá
          para criar, ouvir e baixar normalmente, e seus créditos continuam guardados.
        </p>
      </div>
    </div>
  )
}
