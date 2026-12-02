"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { SearchIcon } from "@/components/icons/search"
import { XIcon } from "@/components/icons/x"
import { CATEGORIES, MAX_SEARCH_LENGTH } from "@/lib/categories"

/** Monta o endereço da galeria com a busca e a categoria. */
export function galleryHref(search: string, category: string | null) {
  const params = new URLSearchParams()
  if (search.trim()) params.set("q", search.trim())
  if (category) params.set("categoria", category)
  const query = params.toString()
  return query ? `/feed?${query}` : "/feed"
}

/**
 * Busca pelo nome e categorias. O estado fica na URL (?q=&categoria=): dá para compartilhar e o
 * servidor filtra no banco.
 */
export function GalleryFilters({ search, category }: { search: string; category: string | null }) {
  const router = useRouter()
  const [text, setText] = useState(search)
  const [pending, startTransition] = useTransition()
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  function go(nextSearch: string, nextCategory: string | null) {
    clearTimeout(timer.current)
    startTransition(() => router.replace(galleryHref(nextSearch, nextCategory), { scroll: false }))
  }

  function onType(value: string) {
    setText(value)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => go(value, category), 350)
  }

  return (
    // `contents`: a busca vira filha direta da seção da galeria e o sticky vale até o fim do grid.
    <div className="contents" data-pending={pending ? "" : undefined}>
      {/* Ao chegar na busca rolando, ela gruda logo abaixo do cabeçalho e não some. */}
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault()
          go(text, category)
        }}
        className="sticky top-[calc(4rem+var(--notice-height,0px))] z-20 -mx-4 bg-[#FCF5EB]/90 px-4 py-2 backdrop-blur-md"
      >
        <div className="relative">
          <label htmlFor="busca" className="sr-only">
            Buscar figurinha pelo nome
          </label>
          <AnimatedIcon
            icon={SearchIcon}
            size={16}
            trigger="form"
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#111B21]/45"
          />
          <input
            id="busca"
            data-testid="gallery-search"
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            maxLength={MAX_SEARCH_LENGTH}
            placeholder="Buscar pelo nome"
            value={text}
            onChange={(event) => onType(event.target.value)}
            className="h-12 w-full rounded-full border border-[#111B21]/15 bg-white pr-11 pl-10 text-base outline-none focus-visible:border-[#008069] focus-visible:ring-3 focus-visible:ring-[#008069]/20 [&::-webkit-search-cancel-button]:hidden"
          />
          {text ? (
            <button
              type="button"
              aria-label="Limpar busca"
              onClick={() => {
                setText("")
                go("", category)
              }}
              className="absolute top-1/2 right-1.5 grid size-9 -translate-y-1/2 place-items-center rounded-full text-[#111B21]/60 hover:bg-black/5"
            >
              <AnimatedIcon icon={XIcon} size={16} />
            </button>
          ) : null}
        </div>
      </form>
      <div
        className="-mx-4 mt-1 mb-5 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
        role="group"
        aria-label="Categorias"
        data-testid="gallery-categories"
      >
        {[{ slug: null, label: "Todas" }, ...CATEGORIES].map((option) => {
          const selected = category === option.slug
          return (
            <button
              key={option.slug ?? "todas"}
              type="button"
              aria-pressed={selected}
              onClick={() => go(text, option.slug)}
              className={`min-h-10 shrink-0 touch-manipulation rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition-colors ${
                selected
                  ? "border-[#25D366]/50 bg-[#E6FFDA] text-[#103928]"
                  : "border-[#111B21]/15 bg-white text-[#111B21] hover:border-[#008069]/50"
              }`}
            >
              {option.label}
            </button>
          )
        })}
      </div>
      {pending ? <p className="-mt-3 mb-5 text-xs text-[#111B21]/55" aria-live="polite">Buscando…</p> : null}
    </div>
  )
}
