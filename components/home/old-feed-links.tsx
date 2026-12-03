"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"

/** O feed morava na home: links já compartilhados (/#figurinha-<id>, /#feed) seguem para o feed. O servidor não vê o #. */
export function OldFeedLinks() {
  const router = useRouter()
  useEffect(() => {
    const { hash } = window.location
    if (hash.startsWith("#figurinha-")) router.replace(`/feed/${encodeURIComponent(hash.slice("#figurinha-".length))}`)
    else if (hash === "#feed") router.replace("/feed")
  }, [router])
  return null
}
