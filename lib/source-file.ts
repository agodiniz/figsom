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

export const UNREADABLE_FILE_MESSAGE =
  "Não consegui abrir esse vídeo no celular. Salva ele no aparelho e escolhe de novo."

/**
 * Copia o vídeo escolhido para a memória assim que a pessoa escolhe. No Android, o File do seletor é só uma
 * referência ao arquivo do aparelho (ou de outro app), e a leitura dela pode ser negada segundos depois: a prévia
 * abre, mas a exportação falha na hora. A cópia não depende mais da referência.
 *
 * Se nem agora der para ler, devolve o arquivo original (a gravação da prévia ainda pode funcionar) e o motivo.
 */
export async function copySourceToMemory(file: File): Promise<{ file: File; problem: string | null }> {
  try {
    const bytes = await file.arrayBuffer()
    return {
      file: new File([bytes], file.name, { type: file.type, lastModified: file.lastModified }),
      problem: null,
    }
  } catch (error) {
    console.error(error)
    return { file, problem: errorCause(error) }
  }
}

/**
 * Só o nome do erro ("NotReadableError", "RuntimeError"), para o PostHog. A mensagem fica de fora: ela pode trazer o
 * nome do arquivo ou um endereço. O ffmpeg.wasm rejeita com texto ("RuntimeError: Aborted()"), não com Error.
 */
export function errorCause(error: unknown): string {
  if (error instanceof Error && error.cause !== undefined) return errorCause(error.cause)
  const name =
    typeof error === "string"
      ? error.match(/^[A-Za-z]*Error(?=:|$)/)?.[0]
      : (error as { name?: unknown } | null | undefined)?.name
  return typeof name === "string" && /^[A-Za-z]{1,40}$/.test(name) ? name : "desconhecido"
}
