"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, useTransition } from "react"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { SearchIcon } from "@/components/icons/search"
import { XIcon } from "@/components/icons/x"
import { parseSearch } from "@/lib/search-link"

/** Links passam do limite de um nome: o campo aceita até isso. */
const MAX_QUERY = 300

/** Endereço do feed com a busca (?q=). */
export function feedHref(query: string) {
  const text = query.trim()
  return text ? `/feed?${new URLSearchParams({ q: text }).toString()}` : "/feed"
}

/**
 * Barra do topo do feed, como no Explorar do Instagram.
 * Aceita nome ou link: link de uma figurinha nossa abre a figurinha; outro link procura pelo vídeo de origem.
 * O texto fica na URL (?q=), então dá para compartilhar a busca. Rolando, a barra gruda no topo.
 */
export function FeedSearch({ query }: { query: string }) {
  const router = useRouter()
  const [text, setText] = useState(query)
  const [pending, startTransition] = useTransition()
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  function go(value: string) {
    clearTimeout(timer.current)
    const parsed = parseSearch(value, window.location.hostname)
    if (parsed.kind === "sticker") {
      router.push(`/feed/${parsed.id}`)
      return
    }
    startTransition(() => router.replace(feedHref(value), { scroll: false }))
  }

  function onType(value: string) {
    setText(value)
    clearTimeout(timer.current)
    // Link colado vai na hora; nome espera a pessoa parar de digitar.
    const delay = parseSearch(value, window.location.hostname).kind === "name" ? 350 : 0
    timer.current = setTimeout(() => go(value), delay)
  }

  return (
    <form
      role="search"
      data-pending={pending ? "" : undefined}
      onSubmit={(event) => {
        event.preventDefault()
        go(text)
      }}
      className="sticky top-[calc(4rem+var(--notice-height,0px))] z-20 -mx-4 mb-2 flex items-center bg-[#FCF5EB]/90 px-4 py-2 backdrop-blur-md"
    >
      <div className="relative w-full sm:max-w-sm">
        <label htmlFor="busca" className="sr-only">
          Buscar figurinha pelo nome ou pelo link
        </label>
        <AnimatedIcon
          icon={SearchIcon}
          size={16}
          trigger="form"
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#111B21]/50"
        />
        <input
          id="busca"
          data-testid="gallery-search"
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={MAX_QUERY}
          placeholder="Buscar pelo nome ou colar um link"
          value={text}
          onChange={(event) => onType(event.target.value)}
          className="h-10 w-full rounded-full border-0 bg-[#111B21]/[0.07] pr-10 pl-10 text-base sm:text-sm outline-none placeholder:text-[#111B21]/45 focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-[#008069]/40 [&::-webkit-search-cancel-button]:hidden"
        />
        {text ? (
          <button
            type="button"
            aria-label="Limpar busca"
            onClick={() => {
              setText("")
              go("")
            }}
            className="absolute top-1/2 right-1 grid size-8 -translate-y-1/2 place-items-center rounded-full text-[#111B21]/60 hover:bg-black/5"
          >
            <AnimatedIcon icon={XIcon} size={16} />
          </button>
        ) : null}
        {pending ? (
          <span className="sr-only" aria-live="polite">
            Buscando…
          </span>
        ) : null}
      </div>
    </form>
  )
}
