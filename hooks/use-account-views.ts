"use client"

import { useEffect } from "react"
import { authClient } from "@/lib/auth-client"
import { flushViews, setAccountSync } from "@/lib/seen-stickers"

/** Com conta entrada, as figurinhas vistas no feed também ficam guardadas nela (vale em qualquer aparelho). */
export function useAccountViews() {
  const { data: session } = authClient.useSession()
  const signedIn = Boolean(session?.user)
  useEffect(() => {
    if (!signedIn) return
    setAccountSync(true)
    return () => {
      flushViews()
      setAccountSync(false)
    }
  }, [signedIn])
}
