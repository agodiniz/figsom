import { MAX_UPLOAD_BYTES } from "@/lib/constants"

const FILE_ACCEPT =
  "video/mp4,video/quicktime,video/webm,video/*,.mp4,.mov,.webm,.MP4,.MOV,.WEBM"

export { FILE_ACCEPT }

export function validateSourceFile(file: { name: string; type: string; size: number }) {
  if (file.size <= 0) {
    return "Não consegui ler esse arquivo. No iPhone, escolhe o vídeo de novo pelo Fotos."
  }
  if (file.size > MAX_UPLOAD_BYTES) return "Esse vídeo passa de 100 MB."

  const extension = file.name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? ""
  const type = file.type.toLowerCase()
  const extOk = extension === "mp4" || extension === "mov" || extension === "webm"
  const typeOk =
    type === "video/mp4" ||
    type === "video/quicktime" ||
    type === "video/webm" ||
    type === "video/x-matroska"
  const genericType = type === "" || type === "application/octet-stream" || type.startsWith("video/")

  if (extOk && (typeOk || genericType)) return null
  if (!extension && typeOk) return null
  return "Usa um vídeo MP4, MOV ou WebM."
}
