"use client"

import Link from "next/link"
import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { openCookiePreferences, readConsent, writeConsent, type ConsentChoice } from "@/lib/consent"
import { cn } from "@/lib/utils"

export function CookiePreferencesButton({
  className,
  label = "Preferências de cookies",
}: {
  className?: string
  label?: string
}) {
  return (
    <button
      type="button"
      className={cn("text-left text-sm font-medium text-[#008069] underline-offset-4 hover:underline", className)}
      onClick={() => openCookiePreferences()}
    >
      {label}
    </button>
  )
}

function subscribeConsent(onChange: () => void) {
  window.addEventListener("figsom:consent", onChange)
  window.addEventListener("storage", onChange)
  return () => {
    window.removeEventListener("figsom:consent", onChange)
    window.removeEventListener("storage", onChange)
  }
}

function readClientConsent() {
  return readConsent() ?? "unset"
}

function readServerConsent() {
  return "unset"
}

export function CookieConsent({ openSignal = 0 }: { openSignal?: number }) {
  const bannerRef = useRef<HTMLDivElement>(null)
  const stored = useSyncExternalStore(subscribeConsent, readClientConsent, readServerConsent)
  const [open, setOpen] = useState(false)
  const [measure, setMeasure] = useState(false)
  const [seenSignal, setSeenSignal] = useState(openSignal)
  if (openSignal !== seenSignal) {
    setSeenSignal(openSignal)
    if (openSignal > 0) {
      setMeasure(readConsent() === "measurement")
      setOpen(true)
    }
  }

  const showBanner = stored !== "essential" && stored !== "measurement" && !open

  useEffect(() => {
    const node = bannerRef.current
    if (!showBanner || !node) {
      document.documentElement.style.setProperty("--cookie-offset", "0px")
      return
    }
    const apply = () => {
      document.documentElement.style.setProperty("--cookie-offset", `${node.offsetHeight}px`)
    }
    apply()
    const observer = new ResizeObserver(apply)
    observer.observe(node)
    return () => {
      observer.disconnect()
      document.documentElement.style.setProperty("--cookie-offset", "0px")
    }
  }, [showBanner])

  function save(next: ConsentChoice) {
    writeConsent(next)
    setMeasure(next === "measurement")
    setOpen(false)
  }

  return (
    <>
      {showBanner ? (
        <div
          ref={bannerRef}
          data-testid="cookie-banner"
          data-cookie-banner=""
          className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 bg-white px-4 py-4 shadow-[0_-12px_40px_-24px_rgba(17,27,33,0.45)]"
          style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
        >
          <div className="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="text-sm font-semibold">Cookies neste aparelho</p>
              <p className="mt-1 text-sm leading-relaxed text-[#111B21]/75">
                Os essenciais ficam sempre ligados. Sem aceitar, medimos o uso só de forma anônima, sem cookie e
                sem gravar a tela e sem anúncios. Aceitando, o PostHog guarda um cookie e pode gravar a sessão para
                acharmos problemas, e o Google pode mostrar anúncios, com os cookies dele.{" "}
                <Link href="/cookies" className="font-semibold text-[#008069] underline-offset-4 hover:underline">
                  Saiba mais
                </Link>
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button type="button" variant="outline" className="h-11 bg-white" onClick={() => save("essential")}>
                Só o essencial
              </Button>
              <Button
                type="button"
                className="h-11 bg-[#25D366] text-[#111B21] hover:bg-[#1ebe5d]"
                onClick={() => save("measurement")}
              >
                Aceitar
              </Button>
              <Button type="button" variant="ghost" className="h-11" onClick={() => setOpen(true)}>
                Preferências
              </Button>
            </div>
          </div>
        </div>
      ) : null}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Preferências de cookies</DialogTitle>
            <DialogDescription>
              Essenciais ficam ligados. Medição é opcional: sem ela, contamos o uso só de forma anônima, sem cookie
              e sem gravar a tela.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <label className="flex items-start justify-between gap-3 rounded-2xl border border-black/10 bg-[#FCF5EB] px-3 py-3">
              <span>
                <span className="block text-sm font-semibold">Essenciais</span>
                <span className="mt-1 block text-sm text-[#111B21]/70">
                  Lembram se você já respondeu. Sempre ativos.
                </span>
              </span>
              <input type="checkbox" checked disabled className="mt-1 size-5 accent-[#008069]" />
            </label>
            <label className="flex items-start justify-between gap-3 rounded-2xl border border-black/10 px-3 py-3">
              <span>
                <span className="block text-sm font-semibold">Medição e anúncios</span>
                <span className="mt-1 block text-sm text-[#111B21]/70">
                  PostHog: cookie para reconhecer a visita e gravação da sessão, com o que você digita escondido.
                  Google AdSense: anúncios no site, com os cookies do Google.
                </span>
              </span>
              <input
                type="checkbox"
                checked={measure}
                onChange={(event) => setMeasure(event.target.checked)}
                className="mt-1 size-5 accent-[#25D366]"
              />
            </label>
          </div>
          <Button
            type="button"
            className="h-11 bg-[#25D366] text-[#111B21] hover:bg-[#1ebe5d]"
            onClick={() => save(measure ? "measurement" : "essential")}
          >
            Salvar escolha
          </Button>
        </DialogContent>
      </Dialog>
    </>
  )
}
