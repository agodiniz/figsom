"use client"

import { useEffect, useRef } from "react"
import { track } from "@/lib/analytics"
import { authClient } from "@/lib/auth-client"

/** Uma vez por abertura de /criar, com se a pessoa já entrou. O $pageview continua sendo a visita. */
export function TrackCriar() {
  const { data, isPending } = authClient.useSession()
  const sent = useRef(false)

  useEffect(() => {
    if (sent.current || isPending) return
    sent.current = true
    track("criar_aberto", { logado: Boolean(data?.user) })
  }, [data?.user, isPending])

  return null
}
