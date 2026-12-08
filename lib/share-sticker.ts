import { toast } from "sonner"
import type { ShareChannel } from "@/lib/feed-analytics"
import { galleryStickerUrl } from "@/lib/whatsapp-share"

/** O link da figurinha com `?ref=<id>&canal=<canal>`: quem abrir conta como vindo de um compartilhamento. */
export function sharedStickerUrl(id: string, channel: ShareChannel) {
  const url = new URL(galleryStickerUrl(id))
  url.searchParams.set("ref", id)
  url.searchParams.set("canal", channel)
  return url.toString()
}

/**
 * Compartilha o link da figurinha (/feed/<id>) pela folha do aparelho; sem ela, copia o link. `onShared` recebe o
 * canal quando o link saiu de fato (a folha não diz qual app a pessoa escolheu: fica "nativo").
 */
export async function shareSticker(id: string, title: string, onShared?: (channel: ShareChannel) => void) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text: "Olha essa figurinha com áudio", url: sharedStickerUrl(id, "nativo") })
      onShared?.("nativo")
      return
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return
    }
  }
  try {
    await navigator.clipboard.writeText(sharedStickerUrl(id, "copiar_link"))
    toast.success("Link copiado.")
    onShared?.("copiar_link")
  } catch {
    toast.error("Não deu para copiar o link.")
  }
}
