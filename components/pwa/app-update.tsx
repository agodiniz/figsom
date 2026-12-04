"use client"

import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { RotateCCWIcon } from "@/components/icons/rotate-ccw"
import { Button } from "@/components/ui/button"
import { BUILD_ID, CHANGELOG, unseenNotes, type ReleaseNote } from "@/lib/changelog"

const SEEN_KEY = "figsom-novidades"
const CHECK_EVERY_MS = 30 * 60 * 1000
const MIN_GAP_MS = 60 * 1000

type Notice = { kind: "update" | "news"; notes: ReleaseNote[]; latest: string | null }

function markSeen(id: string | null) {
  try {
    if (id) localStorage.setItem(SEEN_KEY, id)
  } catch {
    // Sem armazenamento, as novidades podem aparecer de novo.
  }
}

/**
 * Aviso de versão nova: o app instalado fica dias aberto. Mostra o que mudou e só recarrega no toque. Quem já abriu
 * na versão nova vê as novidades uma vez. No editor espera sair, para não perder o vídeo.
 */
export function AppUpdate() {
  const pathname = usePathname()
  const [notice, setNotice] = useState<Notice | null>(null)

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return
    const latest = CHANGELOG[0]?.id ?? null
    let last = 0
    let dismissedBuild: string | null = null

    const seen = readSeen()
    if (seen === null) markSeen(latest)
    else if (seen !== latest) queueMicrotask(() => setNotice({ kind: "news", notes: unseenNotes(CHANGELOG, seen), latest }))

    async function check() {
      if (document.visibilityState !== "visible" || !navigator.onLine || Date.now() - last < MIN_GAP_MS) return
      last = Date.now()
      try {
        const response = await fetch("/api/versao", { cache: "no-store" })
        if (!response.ok) return
        const body = (await response.json()) as { build: string; notes: ReleaseNote[] }
        if (!body.build || body.build === BUILD_ID || body.build === dismissedBuild) return
        dismissedBuild = body.build
        setNotice({ kind: "update", notes: unseenNotes(body.notes, latest ?? ""), latest: body.notes[0]?.id ?? null })
      } catch {
        // Sem rede: confere depois.
      }
    }
    const run = () => void check()
    run()
    const timer = window.setInterval(run, CHECK_EVERY_MS)
    document.addEventListener("visibilitychange", run)
    window.addEventListener("online", run)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", run)
      window.removeEventListener("online", run)
    }
  }, [])

  if (!notice || pathname.startsWith("/criar")) return null
  const update = notice.kind === "update"

  return (
    <section
      role="status"
      data-testid="app-update"
      aria-label={update ? "Nova versão disponível" : "Novidades"}
      className="fixed inset-x-4 z-40 mx-auto grid max-h-[60dvh] max-w-sm gap-3 overflow-y-auto rounded-3xl bg-white p-5 shadow-[0_24px_60px_-20px_rgba(17,27,33,0.55)] ring-1 ring-[#111B21]/10 max-lg:mb-12 lg:mr-6"
      style={{ bottom: "calc(var(--bottom-nav-height) + var(--cookie-offset, 0px))" }}
    >
      <h2 className="text-lg font-bold">{update ? "Nova versão disponível" : "Novidades"}</h2>
      {notice.notes.length === 0 ? (
        <p className="text-sm text-[#111B21]/75">Melhorias e correções.</p>
      ) : (
        notice.notes.map((note) => (
          <div key={note.id}>
            <h3 className="text-sm font-semibold">{note.title}</h3>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-[#111B21]/75">
              {note.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))
      )}
      {/* Sempre "Atualizar": recarregar também traz a versão mais nova do service worker e das páginas guardadas. */}
      <div className="flex gap-2">
        <Button
          type="button"
          className="h-11 flex-1"
          onClick={() => {
            markSeen(notice.latest)
            window.location.reload()
          }}
        >
          <AnimatedIcon icon={RotateCCWIcon} size={16} />
          Atualizar
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="h-11"
          onClick={() => {
            // Nas novidades da versão que já está aberta, "Depois" conta como visto; versão nova volta a avisar.
            if (!update) markSeen(notice.latest)
            setNotice(null)
          }}
        >
          Depois
        </Button>
      </div>
    </section>
  )
}

function readSeen() {
  try {
    return localStorage.getItem(SEEN_KEY)
  } catch {
    // Sem armazenamento não dá para saber o que já foi visto.
    return CHANGELOG[0]?.id ?? null
  }
}
