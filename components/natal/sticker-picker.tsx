"use client"

import { Lock, Pause, Play, Search } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { toast } from "sonner"
import { CardStickerEditor } from "@/components/editor/video-editor"
import { MIN_STICKERS } from "@/lib/card-rules"
import { CATEGORIES, normalizeSearch } from "@/lib/categories"
import { mediaSrc, thumbSrc } from "@/lib/media-url"
import { cn } from "@/lib/utils"

/** `claim` é o segredo de uma figurinha criada antes da conta. */
export type Picked = { id: string; title: string | null; thumbnailUrl: string; videoUrl: string; claim?: string }
type Tab = "criar" | "acervo" | "minhas"

const TABS: { id: Tab; label: string }[] = [
  { id: "criar", label: "Criar" },
  { id: "minhas", label: "Criadas" },
  { id: "acervo", label: "Acervo" },
]

function pageUrl(tab: Tab, term: string | null, category: string | null, skip: number) {
  const params = new URLSearchParams({ de: tab })
  if (term) params.set("q", term)
  if (tab === "acervo" && category) params.set("categoria", category)
  if (skip > 0) params.set("pular", String(skip))
  return `/api/cartao/figurinhas?${params}`
}

/** Passo das figurinhas: criar, acervo de Natal ou as figurinhas da pessoa. */
export function StickerPicker({
  cardId,
  max,
  picked,
  mine,
  onToggle,
  onCreated,
}: {
  cardId: string | null
  max: number
  picked: Picked[]
  /** Criadas neste cartão: sem conta, o servidor ainda não as lista em "Criadas". */
  mine: Picked[]
  onToggle: (sticker: Picked) => void
  onCreated: (sticker: Picked) => void
}) {
  const [tab, setTab] = useState<Tab>("criar")
  // Aviso depois de criar; some ao sair do passo, junto com o componente.
  const [created, setCreated] = useState(false)
  const [query, setQuery] = useState("")
  const [term, setTerm] = useState<string | null>(null)
  const [category, setCategory] = useState<string | null>(null)
  const [list, setList] = useState<{ key: string; stickers: Picked[]; more: boolean } | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const key = `${tab}|${term ?? ""}|${tab === "acervo" ? (category ?? "") : ""}`
  const keyRef = useRef(key)

  // Espera a pessoa parar de digitar antes de buscar (o limite do servidor é de 60 pedidos por minuto).
  useEffect(() => {
    const timer = setTimeout(() => setTerm(normalizeSearch(query)), 350)
    return () => clearTimeout(timer)
  }, [query])

  useEffect(() => {
    keyRef.current = key
    if (tab === "criar") return
    let stale = false
    fetch(pageUrl(tab, term, category, 0))
      .then((response) => response.json())
      .then((data: { stickers?: Picked[]; more?: boolean }) => !stale && setList({ key, stickers: data.stickers ?? [], more: !!data.more }))
      .catch(() => !stale && setList({ key, stickers: [], more: false }))
    return () => {
      stale = true
    }
  }, [key, tab, term, category])

  async function loadMore() {
    if (!list || loadingMore) return
    const from = key
    setLoadingMore(true)
    try {
      const data = (await (await fetch(pageUrl(tab, term, category, list.stickers.length))).json()) as { stickers?: Picked[]; more?: boolean }
      if (keyRef.current !== from) return
      setList((current) => {
        if (!current || current.key !== from) return current
        const seen = new Set(current.stickers.map((item) => item.id))
        const added = (data.stickers ?? []).filter((item) => !seen.has(item.id))
        return { ...current, stickers: [...current.stickers, ...added], more: !!data.more }
      })
    } catch {
      toast.error("Não deu pra carregar mais. Tente de novo.")
    } finally {
      setLoadingMore(false)
    }
  }

  const chosen = new Set(picked.map((sticker) => sticker.id))
  const videoRef = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState<string | null>(null)

  function play(sticker: Picked) {
    if (playing === sticker.id) return setPlaying(null)
    // O <video> da figurinha precisa existir ainda dentro do toque: o iPhone só libera o som assim.
    flushSync(() => setPlaying(sticker.id))
    void videoRef.current?.play().catch((error: unknown) => {
      // Trocar de figurinha interrompe a anterior: isso não é falha.
      if (error instanceof DOMException && error.name === "AbortError") return
      setPlaying(null)
      toast.error("Não deu pra tocar essa figurinha.")
    })
  }

  const loaded = list?.key === key ? list.stickers : null
  // Sem conta, o servidor não lista as criadas: entram as deste cartão, filtradas pela mesma busca.
  const ownHere = tab === "minhas" ? mine.filter((item) => !term || (normalizeSearch(item.title) ?? "").includes(term)) : []
  const stickers = loaded ? [...ownHere, ...loaded.filter((item) => !ownHere.some((own) => own.id === item.id))] : null

  return (
    <div className="grid gap-4">
      {picked.length > 0 ? (
        <ul className="flex gap-2 overflow-x-auto p-1" aria-label="No cartão">
          {picked.map((sticker, index) => (
            <li key={sticker.id} className="shrink-0">
              <button
                type="button"
                onClick={() => onToggle(sticker)}
                aria-label={`Tirar a figurinha ${index + 1}`}
                className="relative block size-16 overflow-hidden rounded-xl ring-2 ring-[#25D366]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={thumbSrc(sticker.thumbnailUrl, 256)} alt="" className="size-full object-cover" />
                <span className="absolute top-0 left-0 rounded-br-lg bg-[#103928] px-1.5 text-xs font-bold text-white">
                  {index + 1}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="text-sm text-[#111B21]/65">
        {picked.length} de {max} · mínimo {MIN_STICKERS}. Toque numa escolhida para tirar.
      </p>
      {created ? (
        <p role="status" className="flex items-center gap-3 rounded-2xl bg-[#E6FFDA] p-4 text-sm font-semibold text-[#103928]">
          <Lock className="size-4 shrink-0" aria-hidden="true" />
          Figurinha adicionada ao seu cartão. É privada: não aparece no feed.
        </p>
      ) : null}
      <div role="tablist" className="grid grid-cols-3 gap-1 rounded-full bg-[#111B21]/8 p-1">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => {
              setPlaying(null)
              setTab(item.id)
            }}
            className={cn("h-11 rounded-full text-sm font-bold", tab === item.id && "bg-white shadow")}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab !== "criar" ? (
        <div className="grid gap-3">
          <label className="relative block">
            <span className="sr-only">Buscar figurinha</span>
            <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-[#111B21]/50" aria-hidden="true" />
            <input
              type="search"
              value={query}
              maxLength={60}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar figurinha"
              className="h-12 w-full rounded-full bg-white pr-4 pl-11 text-base ring-1 ring-[#111B21]/10 outline-none focus:ring-4 focus:ring-[#25D366]"
            />
          </label>
          {tab === "acervo" ? (
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Categorias">
              {[{ slug: null, label: "Todas" }, ...[...CATEGORIES].sort((a, b) => Number(b.slug === "natal-acervo") - Number(a.slug === "natal-acervo"))].map((item) => (
                <button
                  key={item.slug ?? "todas"}
                  type="button"
                  aria-pressed={category === item.slug}
                  onClick={() => setCategory(item.slug)}
                  className={cn(
                    "h-9 shrink-0 rounded-full px-4 text-sm font-bold ring-1 ring-[#111B21]/15",
                    category === item.slug ? "bg-[#103928] text-white ring-0" : "bg-white",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === "criar" ? (
        picked.length >= max ? (
          <p className="rounded-2xl bg-white p-4 text-sm">O cartão está cheio. Tire uma para criar outra.</p>
        ) : (
          <CardStickerEditor
            card={{
              id: cardId,
              onSticker: (sticker) => {
                setCreated(true)
                onCreated(sticker)
              },
            }}
          />
        )
      ) : !stickers ? (
        <div className="h-48 animate-pulse rounded-2xl bg-[#111B21]/8" />
      ) : stickers.length === 0 ? (
        <p className="rounded-2xl bg-white p-4 text-sm">
          {term || category
            ? "Nenhuma figurinha com essa busca."
            : tab === "minhas"
              ? "Você ainda não criou nenhuma figurinha."
              : "Nada por aqui ainda."}
        </p>
      ) : (
        <ul className="grid grid-cols-3 gap-2">
          {stickers.map((sticker) => (
            <li key={sticker.id} className="relative">
              <button
                type="button"
                aria-pressed={chosen.has(sticker.id)}
                aria-label={sticker.title ?? "Figurinha"}
                disabled={!chosen.has(sticker.id) && picked.length >= max}
                onClick={() => onToggle(sticker)}
                className={cn(
                  "block aspect-square w-full overflow-hidden rounded-2xl bg-[#111B21]/8 disabled:opacity-40",
                  chosen.has(sticker.id) && "ring-4 ring-[#25D366]",
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={thumbSrc(sticker.thumbnailUrl, 256)} alt="" loading="lazy" className="size-full object-cover" />
              </button>
              {playing === sticker.id ? (
                <video
                  ref={videoRef}
                  src={mediaSrc(sticker.videoUrl)}
                  poster={thumbSrc(sticker.thumbnailUrl, 256)}
                  playsInline
                  onEnded={() => setPlaying(null)}
                  className="pointer-events-none absolute inset-0 size-full rounded-2xl object-cover"
                />
              ) : null}
              <button
                type="button"
                onClick={() => play(sticker)}
                aria-label={`${playing === sticker.id ? "Parar" : "Ouvir"} ${sticker.title ?? "figurinha"}`}
                className="absolute right-1.5 bottom-1.5 grid size-10 place-items-center rounded-full bg-[#103928]/85 text-white shadow"
              >
                {playing === sticker.id ? (
                  <Pause className="size-4 fill-current" aria-hidden="true" />
                ) : (
                  <Play className="ml-0.5 size-4 fill-current" aria-hidden="true" />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {tab !== "criar" && list?.key === key && list.more ? (
        <button
          type="button"
          onClick={() => void loadMore()}
          disabled={loadingMore}
          className="h-12 rounded-full bg-white font-bold ring-1 ring-[#111B21]/15 disabled:opacity-60"
        >
          {loadingMore ? "Carregando…" : "Carregar mais"}
        </button>
      ) : null}
    </div>
  )
}
