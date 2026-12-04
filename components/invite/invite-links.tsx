"use client"

import { useEffect } from "react"
import { authClient } from "@/lib/auth-client"
import { INVITE_PARAM, isInviteOffer, setInviteOffer, type InviteOffer } from "@/lib/invite-link"

/**
 * Convite pelo link das figurinhas. Com conta: busca o código (e quanto o convite dá) uma vez, para os links compartilhados levarem
 * `?c=<código>` (lib/invite-link.ts). Sem conta: quem abriu um link com `?c=` fica com o convite guardado no cookie
 * (POST /api/convite) até criar a conta. Nos dois casos o `?c=` sai da barra de endereço, para não ser repassado
 * com o código de outra pessoa.
 */
export function InviteLinks() {
  const { data: session, isPending } = authClient.useSession()
  const userId = session?.user.id ?? null

  useEffect(() => {
    if (isPending) return
    const url = new URL(window.location.href)
    const shared = url.searchParams.get(INVITE_PARAM)
    if (shared) {
      url.searchParams.delete(INVITE_PARAM)
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash)
      if (!userId) {
        void fetch("/api/convite", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: shared }),
        }).catch(() => undefined)
      }
    }
  }, [isPending, userId])

  useEffect(() => {
    if (!userId) {
      setInviteOffer(null)
      return
    }
    const key = `figsom_convite:${userId}`
    const saved = readSaved(key)
    if (saved) {
      setInviteOffer(saved)
      return
    }
    let cancelled = false
    fetch("/api/convite")
      .then((response) => (response.ok ? response.json() : null))
      .then((body: unknown) => {
        const offer = isInviteOffer(body) ? body : null
        if (cancelled) return
        setInviteOffer(offer)
        if (offer) save(key, offer)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [userId])

  return null
}

// O código não muda: uma busca por sessão do navegador basta. Sem sessionStorage (modo privado antigo), busca de novo.
function readSaved(key: string): InviteOffer | null {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(key) ?? "null")
    return isInviteOffer(saved) ? saved : null
  } catch {
    return null
  }
}

function save(key: string, offer: InviteOffer) {
  try {
    sessionStorage.setItem(key, JSON.stringify(offer))
  } catch {
    // Só perde o atalho.
  }
}
