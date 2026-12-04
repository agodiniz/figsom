"use client"

import { useRouter } from "next/navigation"
import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { FeedTile } from "@/components/feed/feed-explore"
import { FeedPeek } from "@/components/feed/feed-peek"
import { FeedWatch } from "@/components/feed/feed-watch"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { BookmarkMinusIcon } from "@/components/icons/bookmark-minus"
import { Spinner } from "@/components/icons/spinner"
import type { Sticker } from "@/lib/types"

/** Marca no endereço enquanto o modo Assistir está aberto: o voltar do aparelho fecha, como no feed. */
const WATCH_HASH = "#assistir"

/**
 * Figurinhas do pacote no mesmo jeito do feed: capas quadradas; tocar abre o modo Assistir (com reações e
 * comentários), seguindo pelas outras do pacote; segurar abre a prévia, com "Tirar do pacote". "Salvar" no modo
 * Assistir também tira (desmarcando o pacote): ao fechar, a página recarrega a lista.
 */
export function PackStickerGrid({ packId, stickers }: { packId: string; stickers: Sticker[] }) {
  const router = useRouter()
  const [watchAt, setWatchAt] = useState<number | null>(null)
  const [peekAt, setPeekAt] = useState<number | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const pushed = useRef(false)
  const lastSeen = useRef<string | null>(null)

  const openWatch = useCallback(
    (index: number) => {
      const sticker = stickers[index]
      if (!sticker) return
      setPeekAt(null)
      setWatchAt(index)
      lastSeen.current = sticker.id
      window.history.pushState(null, "", `${window.location.pathname}${window.location.search}${WATCH_HASH}`)
      pushed.current = true
    },
    [stickers],
  )

  const afterClose = useCallback(() => {
    setWatchAt(null)
    pushed.current = false
    router.refresh()
    // Volta para a capa da última figurinha vista.
    const id = lastSeen.current
    if (!id) return
    requestAnimationFrame(() => {
      const tile = document.getElementById(`figurinha-${id}`)
      tile?.scrollIntoView({ block: "center" })
      tile?.focus({ preventScroll: true })
    })
  }, [router])

  const closeWatch = useCallback(() => {
    if (pushed.current) window.history.back()
    else afterClose()
  }, [afterClose])

  // O voltar do aparelho fecha o modo Assistir.
  useEffect(() => {
    if (watchAt === null) return
    const onPop = () => {
      if (window.location.hash !== WATCH_HASH) afterClose()
    }
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [watchAt, afterClose])

  const onActiveChange = useCallback((sticker: Sticker) => {
    lastSeen.current = sticker.id
  }, [])

  async function remove(sticker: Sticker) {
    setRemoving(sticker.id)
    try {
      const response = await fetch(`/api/packs/${packId}/stickers`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stickerId: sticker.id }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error || "Não deu para tirar do pacote.")
      setPeekAt(null)
      toast.success(`${sticker.title || "Figurinha"} saiu do pacote.`)
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não deu para tirar do pacote.")
    } finally {
      setRemoving(null)
    }
  }

  const peeked = peekAt !== null ? stickers[peekAt] : null

  return (
    <>
      <ul className="-mx-4 mt-8 grid grid-cols-3 gap-0.5 sm:mx-0 sm:gap-1 lg:grid-cols-6" data-testid="pack-grid">
        {stickers.map((sticker, index) => (
          <li key={sticker.id} className="group/tile relative">
            <FeedTile sticker={sticker} featured={false} onOpen={() => openWatch(index)} onPeek={() => setPeekAt(index)} />
            {/* Com mouse não há toque longo: "tirar" aparece ao passar o mouse (ou no foco do teclado). */}
            <button
              type="button"
              onClick={() => void remove(sticker)}
              disabled={removing !== null}
              aria-label={`Tirar ${sticker.title || "Figurinha"} do pacote`}
              title="Tirar do pacote"
              className="absolute top-2 left-2 hidden size-9 place-items-center rounded-full bg-black/60 text-white opacity-0 outline-none transition-opacity group-hover/tile:opacity-100 hover:bg-black/80 focus-visible:opacity-100 focus-visible:ring-4 focus-visible:ring-[#25D366] [@media(hover:hover)]:grid"
            >
              {removing === sticker.id ? <Spinner size={16} /> : <AnimatedIcon icon={BookmarkMinusIcon} size={16} />}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-center text-xs text-[#111B21]/50">
        <span className="[@media(hover:hover)]:hidden">Toque para assistir. Segure para ver as ações e tirar do pacote.</span>
        <span className="hidden [@media(hover:hover)]:inline">Clique para assistir. Passe o mouse para tirar do pacote.</span>
      </p>

      {peeked && peekAt !== null ? (
        <FeedPeek
          sticker={peeked}
          onClose={() => setPeekAt(null)}
          onWatch={() => openWatch(peekAt)}
          extra={
            <button
              type="button"
              onClick={() => void remove(peeked)}
              disabled={removing !== null}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full text-sm font-semibold text-[#C2410C] outline-none hover:bg-[#C2410C]/8 focus-visible:ring-4 focus-visible:ring-[#C2410C]/30 disabled:opacity-50"
            >
              {removing === peeked.id ? <Spinner size={18} /> : <AnimatedIcon icon={BookmarkMinusIcon} size={18} />}
              Tirar do pacote
            </button>
          }
        />
      ) : null}

      {watchAt !== null ? (
        <FeedWatch
          stickers={stickers}
          startIndex={watchAt}
          hasMore={false}
          loadingMore={false}
          loadFailed={false}
          onNeedMore={noop}
          onActiveChange={onActiveChange}
          onClose={closeWatch}
        />
      ) : null}
    </>
  )
}

function noop() {}
