/**
 * Envio que ficou no meio por falta de conta. Quem toca em "Receber no WhatsApp" sem conta entra pela folha do
 * WhatsApp e, depois de entrar, volta com `?receber=1` no endereço: a página de volta continua o envio sozinha
 * (components/share/resume-send.tsx). Vai no endereço, e não no armazenamento da aba, porque o link de entrada
 * costuma abrir em outro navegador (o do WhatsApp).
 */
export const RESUME_PARAM = "receber"

/** Figurinha recém-criada no editor, mostrada pronta de novo em /criar (o vídeo local se perde ao trocar de aba). */
export const READY_PARAM = "pronta"

export function readyStickerPath(stickerId: string) {
  return `/criar?${READY_PARAM}=${encodeURIComponent(stickerId)}`
}

/** O mesmo caminho, com o pedido de continuar o envio. Mantém a query e o # que já existiam. */
export function withResumeSend(path: string): string {
  const hashAt = path.indexOf("#")
  const hash = hashAt === -1 ? "" : path.slice(hashAt)
  const rest = hashAt === -1 ? path : path.slice(0, hashAt)
  const queryAt = rest.indexOf("?")
  const pathname = queryAt === -1 ? rest : rest.slice(0, queryAt)
  const params = new URLSearchParams(queryAt === -1 ? "" : rest.slice(queryAt + 1))
  params.set(RESUME_PARAM, "1")
  return `${pathname}?${params}${hash}`
}

/** O mesmo caminho, sem o pedido: para links de quem já teve o botão de receber na frente e não deve mandar duas vezes. */
export function withoutResumeSend(path: string): string {
  const hashAt = path.indexOf("#")
  const hash = hashAt === -1 ? "" : path.slice(hashAt)
  const rest = hashAt === -1 ? path : path.slice(0, hashAt)
  const queryAt = rest.indexOf("?")
  if (queryAt === -1) return path
  const params = new URLSearchParams(rest.slice(queryAt + 1))
  params.delete(RESUME_PARAM)
  const query = params.toString()
  return `${rest.slice(0, queryAt)}${query ? `?${query}` : ""}${hash}`
}

/** No navegador: a página abriu para continuar um envio? */
export function wantsResumeSend(): boolean {
  if (typeof window === "undefined") return false
  return new URLSearchParams(window.location.search).get(RESUME_PARAM) === "1"
}

/** Tira o pedido do endereço: recarregar ou voltar para a página não manda de novo. */
export function clearResumeSend() {
  if (typeof window === "undefined") return
  const url = new URL(window.location.href)
  if (!url.searchParams.has(RESUME_PARAM)) return
  url.searchParams.delete(RESUME_PARAM)
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`)
}
