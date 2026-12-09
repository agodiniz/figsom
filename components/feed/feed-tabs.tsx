"use client"

import Link from "next/link"
import { track } from "@/lib/analytics"

export type FeedTab = "para-voce" | "seguindo"

/** Endereço de cada aba do feed: "Para você" é o /feed; "Seguindo" fica na URL (?aba=seguindo). */
export function feedTabHref(tab: FeedTab) {
  return tab === "seguindo" ? "/feed?aba=seguindo" : "/feed"
}

function tabEvent(tab: FeedTab) {
  return tab === "seguindo" ? "seguindo" : "para_voce"
}

/**
 * "Para você" (quem a conta segue e sugestões) e "Seguindo" (só de quem a conta segue, das mais novas), como no X e
 * no Instagram. `tone="dark"`: sobre o vídeo do modo Assistir.
 */
export function FeedTabs({ active, tone = "light" }: { active: FeedTab; tone?: "light" | "dark" }) {
  const dark = tone === "dark"
  const tab = (key: FeedTab, label: string) => {
    const current = active === key
    return (
      <Link
        href={feedTabHref(key)}
        scroll={false}
        replace
        aria-current={current ? "page" : undefined}
        data-testid={`feed-tab-${key}`}
        onClick={() => {
          // feed_aba_trocada: só quando troca de verdade, e se foi na lista de cartões ou no modo Assistir.
          if (!current) track("feed_aba_trocada", { aba: tabEvent(key), de_aba: tabEvent(active), no_assistir: dark })
        }}
        className={`relative inline-flex h-10 items-center px-3 text-[15px] font-bold outline-none transition-colors focus-visible:underline ${
          dark
            ? current
              ? "text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.5)]"
              : "text-white/60 hover:text-white/85 [text-shadow:0_1px_3px_rgb(0_0_0/0.5)]"
            : current
              ? "text-[#111B21]"
              : "text-[#111B21]/50 hover:text-[#111B21]/75"
        }`}
      >
        {label}
        {current ? (
          <span
            aria-hidden="true"
            className={`absolute inset-x-3 bottom-0.5 h-[3px] rounded-full ${dark ? "bg-white" : "bg-[#25D366]"}`}
          />
        ) : null}
      </Link>
    )
  }
  return (
    <nav aria-label="Abas do feed" className="flex items-center justify-center gap-1">
      {tab("para-voce", "Para você")}
      {tab("seguindo", "Seguindo")}
    </nav>
  )
}
