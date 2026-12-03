import { toast } from "sonner"
import { galleryStickerUrl } from "@/lib/whatsapp-share"

/** Compartilha o link da figurinha (/feed/<id>) pela folha do aparelho; sem ela, copia o link. */
export async function shareSticker(id: string, title: string) {
  const url = galleryStickerUrl(id)
  if (navigator.share) {
    try {
      await navigator.share({ title, text: "Olha essa figurinha com áudio", url })
      return
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return
    }
  }
  try {
    await navigator.clipboard.writeText(url)
    toast.success("Link copiado.")
  } catch {
    toast.error("Não deu para copiar o link.")
  }
}
