"use client"

import { useEffect } from "react"
import { toast } from "sonner"
import { authClient } from "@/lib/auth-client"
import {
  publishForm,
  PUBLISHED_EVENT,
  QUEUED_EVENT,
  queuedStickers,
  unqueueSticker,
  type StickerDraft,
} from "@/lib/publish-sticker"
import { downloadLocalFile, WHATSAPP_SHARE_FILENAME } from "@/lib/whatsapp-share"

const RETRY_MS = 60_000

/** Publica as figurinhas criadas sem internet assim que a conexão volta. */
export function PublishQueue() {
  useEffect(() => {
    if (typeof indexedDB === "undefined") return
    let stopped = false
    let busy = false

    async function flush() {
      if (busy || stopped || !navigator.onLine) return
      busy = true
      try {
        // Duas abas abertas não publicam a mesma figurinha ao mesmo tempo.
        if (navigator.locks) await navigator.locks.request("figsom-fila", { ifAvailable: true }, (lock) => (lock ? send() : null))
        else await send()
      } catch {
        // Sem rede ou sem armazenamento: tenta de novo depois.
      } finally {
        busy = false
      }
    }

    async function send() {
      const queue = await queuedStickers()
      if (queue.length === 0) return
      const session = await authClient.getSession()
      if (session.error) return
      const userId = session.data?.user.id ?? null
      for (const draft of queue) {
        // Criada numa conta, só sai por essa conta.
        if (stopped) return
        if (draft.userId && draft.userId !== userId) continue
        const response = await fetch("/api/stickers", { method: "POST", body: publishForm(draft) })
        const body = (await response.json().catch(() => ({}))) as { id?: string; error?: string }
        if (response.ok && body.id) {
          await unqueueSticker(draft.id)
          window.dispatchEvent(new CustomEvent(PUBLISHED_EVENT, { detail: { draftId: draft.id, id: body.id } }))
          toast.success(draft.visibility === "privada" ? "Figurinha salva como privada." : "Figurinha publicada no feed.")
        } else if ([400, 413, 415].includes(response.status)) {
          await unqueueSticker(draft.id)
          reject(draft, body.error)
        } else {
          return
        }
      }
    }

    function reject(draft: StickerDraft, message?: string) {
      toast.error(message ?? "Não deu para publicar a figurinha guardada.", {
        duration: Infinity,
        closeButton: true,
        action: {
          label: "Baixar",
          onClick: () => {
            const url = URL.createObjectURL(draft.whatsapp ?? draft.video)
            downloadLocalFile(url, WHATSAPP_SHARE_FILENAME)
            window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
          },
        },
      })
    }

    const run = () => void flush()
    const onVisible = () => document.visibilityState === "visible" && run()
    run()
    const timer = window.setInterval(run, RETRY_MS)
    window.addEventListener("online", run)
    window.addEventListener(QUEUED_EVENT, run)
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      stopped = true
      window.clearInterval(timer)
      window.removeEventListener("online", run)
      window.removeEventListener(QUEUED_EVENT, run)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [])

  return null
}
