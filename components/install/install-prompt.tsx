"use client"

import { Share, SquarePlus } from "lucide-react"
import { usePathname } from "next/navigation"
import { useSyncExternalStore } from "react"
import { Logo } from "@/components/brand/logo"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { DownloadIcon } from "@/components/icons/download"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { dismissInstall, promptInstall, readInstallMode, subscribeInstall, type InstallMode } from "@/lib/install"
import { readPhoneState, subscribePhoneState } from "@/lib/phone-status"

/** Convite para instalar, logo na entrada. No Android e no computador abre o pedido do navegador; no iPhone explica o caminho. */
export function InstallPrompt() {
  const mode = useSyncExternalStore<InstallMode>(subscribeInstall, readInstallMode, () => "none")
  // A confirmação do WhatsApp aberta tem a vez: o convite volta quando ela fecha.
  const confirming = useSyncExternalStore(subscribePhoneState, () => readPhoneState().promptOpen, () => false)
  // No meio do cadastro ou da entrada, o convite cobria a tela de ativar o número e tirava a pessoa do caminho.
  const pathname = usePathname()
  const signingUp = /^\/(cadastro|entrar|whatsapp)(\/|$)/.test(pathname ?? "")

  // Quem recebe um cartão de Natal (/c/<código>) veio abrir o presente: nada na frente dele.
  // mode é "none" no servidor, então aqui já existe window.location.
  if (mode === "none" || confirming || signingUp || window.location.pathname.startsWith("/c/")) return null

  return (
    <Dialog open onOpenChange={(open) => !open && dismissInstall()}>
      <DialogContent data-testid="install-prompt" className="gap-5 rounded-3xl [--dialog-pad:--spacing(6)]">
        <DialogHeader className="items-center text-center">
          <Logo className="size-16" />
          <DialogTitle className="mt-1 text-xl leading-tight font-bold">
            {mode === "ios" ? "Adicionar à tela de início?" : "Instalar o Figurinhas com áudio?"}
          </DialogTitle>
          <DialogDescription className="text-base text-[#111B21]/75">
            Abra direto pelo ícone, em tela cheia, sem procurar o site.
          </DialogDescription>
        </DialogHeader>

        {mode === "ios" ? (
          <>
            <ol className="grid gap-3 rounded-2xl bg-[#FCF5EB] p-4 text-base">
              <li className="flex items-start gap-3">
                <Share aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[#008069]" />
                <span>
                  Toque em <strong>Compartilhar</strong> no navegador. Se não aparecer, toque antes em <strong>•••</strong>.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <SquarePlus aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[#008069]" />
                <span>
                  Escolha <strong>Adicionar à Tela de Início</strong> e confirme em <strong>Adicionar</strong>.
                </span>
              </li>
            </ol>
            <Button type="button" className="h-12 text-base" onClick={dismissInstall}>
              Entendi
            </Button>
          </>
        ) : (
          <div className="grid gap-2">
            <Button type="button" className="h-12 text-base" onClick={() => void promptInstall().catch(() => {})}>
              <AnimatedIcon icon={DownloadIcon} size={20} />
              Instalar
            </Button>
            <Button type="button" variant="ghost" className="h-12 text-base" onClick={dismissInstall}>
              Agora não
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
