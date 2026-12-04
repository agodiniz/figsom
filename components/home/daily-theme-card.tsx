"use client"

import Link from "next/link"
import { useEffect, useState } from "react"

const STORAGE_KEY = "figsom_tema_pulado"

/**
 * Tema do dia (lib/daily-theme.ts): só uma ideia, sem prazo, prêmio nem contagem. "Pular" esconde até o dia seguinte
 * neste aparelho. Sem localStorage (modo privado antigo), o cartão volta na próxima visita.
 */
export function DailyThemeCard({ day, theme }: { day: string; theme: string }) {
  const [skipped, setSkipped] = useState(false)

  useEffect(() => {
    try {
      // Lido depois de montar: o servidor não sabe o que este aparelho pulou.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (localStorage.getItem(STORAGE_KEY) === day) setSkipped(true)
    } catch {
      // Sem armazenamento: o cartão fica.
    }
  }, [day])

  if (skipped) return null

  function skip() {
    setSkipped(true)
    try {
      localStorage.setItem(STORAGE_KEY, day)
    } catch {
      // Só não lembra amanhã.
    }
  }

  return (
    <section
      aria-labelledby="tema-do-dia"
      data-testid="home-daily-theme"
      className="grid gap-1.5 rounded-[1.75rem] border-2 border-dashed border-[#111B21]/12 bg-[#F7F3EC] p-5"
    >
      <h2 id="tema-do-dia" className="text-xs font-bold tracking-wider text-[#111B21]/60 uppercase">
        Tema do dia
      </h2>
      <p className="text-lg leading-snug font-bold">{theme}</p>
      <p className="text-[15px] text-[#111B21]/65">Só uma ideia para hoje. Pode pular.</p>
      <div className="mt-2 flex gap-2">
        <Link
          href="/criar"
          className="inline-flex h-11 items-center rounded-full bg-[#103928] px-4 text-sm font-semibold text-white outline-none transition-colors hover:bg-[#0b2a1d] focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
        >
          Criar com esse tema
        </Link>
        <button
          type="button"
          onClick={skip}
          className="inline-flex h-11 items-center rounded-full px-4 text-sm font-semibold text-[#111B21]/70 outline-none transition-colors hover:bg-[#111B21]/5 focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
        >
          Pular
        </button>
      </div>
    </section>
  )
}
