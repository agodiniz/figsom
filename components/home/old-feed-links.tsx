"use client"

import { usePathname, useRouter } from "next/navigation"
import { useEffect } from "react"

/**
 * O feed morava na home: links já compartilhados (/#figurinha-<id>, /#feed) seguem para o feed.
 * O servidor não vê o #. Com sessão, / redireciona para /criar e o navegador leva o # junto, então vale lá também.
 */
export function OldFeedLinks() {
  const router = useRouter()
  const pathname = usePathname()
  useEffect(() => {
    if (pathname !== "/" && pathname !== "/criar") return
    const { hash } = window.location
    if (hash.startsWith("#figurinha-")) router.replace(`/feed/${encodeURIComponent(hash.slice("#figurinha-".length))}`)
    else if (hash === "#feed") router.replace("/feed")
  }, [pathname, router])
  return null
}
