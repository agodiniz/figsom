"use client"

import { toast } from "sonner"
import { profilePath } from "@/lib/profiles"

/** Compartilha o link do perfil (folha do aparelho) ou, sem ela, copia. */
export async function shareProfile(handle: string, name: string) {
  const url = `${window.location.origin}${profilePath(handle)}`
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title: `${name} (@${handle})`, text: `Figurinhas com áudio de @${handle}`, url })
      return
    } catch (error) {
      if ((error as { name?: string }).name === "AbortError") return
    }
  }
  try {
    await navigator.clipboard.writeText(url)
    toast.success("Link do perfil copiado.")
  } catch {
    toast.error("Não deu para copiar. O link é " + url)
  }
}
