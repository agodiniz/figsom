"use client"

import { usePathname } from "next/navigation"
import { useEffect } from "react"
import { appPathBefore, resetFeedDepth, track } from "@/lib/analytics"
import { feedOpenOrigin, type FeedSurface } from "@/lib/feed-analytics"

/**
 * feed_aberto, uma vez por visita à página do feed: fica fora da lista, então buscar (que troca só o ?q=) não conta
 * outra abertura. `superficie`: `mosaico` no /feed, `pagina_figurinha` no link /feed/<id>.
 */
export function FeedOpened({ surface }: { surface: FeedSurface }) {
  const pathname = usePathname()
  useEffect(() => {
    resetFeedDepth(surface)
    const search = new URLSearchParams(window.location.search)
    track("feed_aberto", {
      superficie: surface,
      origem: feedOpenOrigin(window.location.search, document.referrer, window.location.hostname, appPathBefore(pathname)),
      com_busca: Boolean(search.get("q")),
    })
    // Uma vez por visita à página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return null
}
