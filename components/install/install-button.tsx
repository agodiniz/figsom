"use client"

import { useSyncExternalStore } from "react"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { DownloadIcon } from "@/components/icons/download"
import { openInstall, readInstallOffer, subscribeInstall, type InstallMode } from "@/lib/install"

/** Fica no rodapé para instalar depois, mesmo quem fechou o convite da entrada. */
export function InstallButton() {
  const offer = useSyncExternalStore<InstallMode>(subscribeInstall, readInstallOffer, () => "none")

  if (offer === "none") return null

  return (
    <button
      type="button"
      data-testid="install-button"
      onClick={openInstall}
      className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-white underline-offset-4 hover:underline"
    >
      <AnimatedIcon icon={DownloadIcon} size={16} />
      {offer === "ios" ? "Adicionar à tela de início" : "Instalar o app"}
    </button>
  )
}
