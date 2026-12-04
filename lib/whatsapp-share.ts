import { withInviteCode } from "@/lib/invite-link"

export const WHATSAPP_SHARE_FILENAME = "figurinha-com-audio.mp4"

export function whatsappFile(blob: Blob) {
  return new File([blob], WHATSAPP_SHARE_FILENAME, { type: "video/mp4" })
}

/** Link da figurinha no feed. Com conta, leva o código de convite de quem compartilha (lib/invite-link.ts). */
export function galleryStickerUrl(id: string) {
  return withInviteCode(`${location.origin}/feed/${id}`)
}

export function whatsappFallbackText(galleryUrl?: string | null) {
  const message = "Fiz uma figurinha no Figurinhas com áudio. Anexe o vídeo MP4 de 512×512."
  return galleryUrl ? `${message} ${galleryUrl}` : message
}

export function whatsappFallbackHref(galleryUrl?: string | null) {
  return `https://wa.me/?text=${encodeURIComponent(whatsappFallbackText(galleryUrl))}`
}

export const SOUND_STICKER_STEPS = [
  "Abra uma conversa no WhatsApp",
  "Toque no ícone de figurinhas > Criar figurinha",
  "Escolha o vídeo do Figurinhas com áudio",
  "Toque no botão de som e mantenha o áudio original",
  "Salve e envie",
] as const

export const SOUND_STICKER_NOTE =
  "Figurinha com som está sendo liberada aos poucos pelo WhatsApp; se o botão de som não aparecer, envie como vídeo."

function isAbort(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError"
}

export function shareWhatsappFile(
  file: File,
  hooks?: { onSuccess?: () => void; onFail?: () => void },
) {
  if (typeof navigator.canShare !== "function" || !navigator.canShare({ files: [file] })) return false
  try {
    void navigator.share({ files: [file] }).then(
      () => {
        hooks?.onSuccess?.()
      },
      (error: unknown) => {
        if (isAbort(error)) return
        hooks?.onFail?.()
      },
    )
  } catch (error) {
    if (isAbort(error)) return true
    return false
  }
  return true
}

export function downloadLocalFile(href: string, filename: string) {
  const anchor = document.createElement("a")
  anchor.href = href
  anchor.download = filename
  anchor.rel = "noopener"
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
}

export function openWhatsappChat(galleryUrl?: string | null) {
  window.open(whatsappFallbackHref(galleryUrl), "_blank", "noopener,noreferrer")
}
