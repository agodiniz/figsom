"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"

/** O feed morava na home: links já compartilhados (/#figurinha-<id>, /#feed) seguem para /feed. O servidor não vê o #. */
export function OldFeedLinks() {
  const router = useRouter()
  useEffect(() => {
    const { hash } = window.location
    if (hash.startsWith("#figurinha-")) router.replace(`/feed${hash}`)
    else if (hash === "#feed") router.replace("/feed")
  }, [router])
  return null
}
