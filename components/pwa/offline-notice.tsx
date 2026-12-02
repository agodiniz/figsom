"use client"

import { useEffect, useRef } from "react"
import { WifiOff } from "lucide-react"
import { toast } from "sonner"
import { useOnline } from "@/hooks/use-online"

/** Faixa presa ao topo enquanto falta internet, em qualquer página. Quando a conexão volta, avisa. */
export function OfflineNotice() {
  const online = useOnline()
  const wasOffline = useRef(false)

  useEffect(() => {
    if (online && wasOffline.current) toast.success("Você está online de novo.")
    wasOffline.current = !online
  }, [online])

  return (
    // A região fica sempre no DOM para o leitor de tela anunciar a mudança.
    <div role="status">
      {online ? null : (
        <p
          data-testid="offline-notice"
          data-offline-notice=""
          className="flex h-9 items-center justify-center gap-2 bg-[#111B21] px-3 text-center text-[13px] font-medium whitespace-nowrap text-white"
        >
          <WifiOff aria-hidden="true" className="size-4 shrink-0" />
          <strong>Você está offline.</strong>
          <span>Dá para criar mesmo assim.</span>
        </p>
      )}
    </div>
  )
}
