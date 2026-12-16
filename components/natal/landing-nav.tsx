"use client"

import { useState } from "react"
import Link from "next/link"
import { MailOpen, Menu, X } from "lucide-react"
import { Logo, Wordmark } from "@/components/brand/logo"
import { OfflineNotice } from "@/components/pwa/offline-notice"

const LINKS = [
  ["#como-funciona", "Como funciona"],
  ["#exemplos", "Exemplos"],
  ["#ideias", "Ideias"],
  ["#perguntas", "Perguntas"],
] as const

/** O menu da landing de Natal, no lugar do cabeçalho do site. */
export function LandingNav() {
  const [open, setOpen] = useState(false)
  return (
    <header className={`sticky top-0 z-40 backdrop-blur-md ${open ? "bg-[#FCF5EB]" : "bg-[#FCF5EB]/95"}`}>
      <div className="mx-auto flex h-18 max-w-[1440px] items-center justify-between gap-4 px-5 lg:h-24 lg:px-20">
        <Link href="/" aria-label="Figurinhas com áudio, início" className="relative flex items-center gap-2.5">
          <span className="relative">
            <Logo className="size-9 lg:size-11" />
            <svg viewBox="0 0 48 48" aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
              <g transform="translate(1 -7)">
                <path d="M3 19c-1-10 5-16 13-16 5 0 9 3 11 8-4-3-8-2-10 1-2 4-3 6-4 8z" fill="#D7332B" />
                <path d="M1.5 17.5l14.5-5 2 6.5-14.5 5z" fill="#FFF" />
              </g>
            </svg>
          </span>
          <Wordmark className="text-lg lg:text-xl" />
        </Link>
        <nav aria-label="Nesta página" className="hidden gap-9 lg:flex">
          {LINKS.map(([href, label]) => (
            <a key={href} href={href} className="text-[17px] font-semibold text-[#111B21] hover:text-[#008069]">
              {label}
            </a>
          ))}
        </nav>
        <Link
          href="/natal/montar"
          className="hidden h-13 items-center gap-2.5 rounded-full bg-[#25D366] px-7 font-extrabold text-[#103928] hover:bg-[#1ebe5d] lg:inline-flex"
        >
          <MailOpen aria-hidden="true" className="size-5" />
          Criar meu cartão
        </Link>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="menu-natal"
          aria-label={open ? "Fechar menu" : "Abrir menu"}
          onClick={() => setOpen(!open)}
          className="grid size-11 place-items-center rounded-full bg-white text-[#111B21] lg:hidden"
        >
          {open ? <X aria-hidden="true" className="size-5" /> : <Menu aria-hidden="true" className="size-5" />}
        </button>
      </div>
      {open ? (
        <nav id="menu-natal" aria-label="Nesta página" className="grid gap-1 px-5 pb-5 lg:hidden">
          {LINKS.map(([href, label]) => (
            <a key={href} href={href} onClick={() => setOpen(false)} className="rounded-full px-3 py-3 font-semibold">
              {label}
            </a>
          ))}
          <Link
            href="/natal/montar"
            className="mt-2 inline-flex h-13 items-center justify-center gap-2.5 rounded-full bg-[#25D366] font-extrabold text-[#103928]"
          >
            <MailOpen aria-hidden="true" className="size-5" />
            Criar meu cartão
          </Link>
        </nav>
      ) : null}
      <OfflineNotice />
    </header>
  )
}
