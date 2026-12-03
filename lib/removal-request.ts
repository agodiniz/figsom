/** Pedido de remoção (/remocao). Sem dependências de servidor: o formulário usa as mesmas regras. */
export const REMOVAL_REASONS = [
  { id: "direitos", label: "Usa conteúdo meu (direito autoral ou imagem)" },
  { id: "pessoal", label: "Mostra a mim ou meus dados sem permissão" },
  { id: "ilegal", label: "Crime ou abuso de criança" },
  { id: "judicial", label: "Ordem judicial ou pedido de autoridade" },
  { id: "outro", label: "Outro motivo" },
] as const

export type RemovalReason = (typeof REMOVAL_REASONS)[number]["id"]

export const REMOVAL_LIMITS = { name: 120, email: 254, links: 2000, details: 4000 }

export type RemovalRequest = { name: string; email: string; links: string; reason: RemovalReason; details: string }

function text(value: unknown, max: number) {
  if (typeof value !== "string") return ""
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, max)
}

/** Confere e limpa o pedido. Devolve o texto do erro (em português) ou o pedido pronto. */
export function parseRemovalRequest(body: Record<string, unknown>): { error: string } | { request: RemovalRequest } {
  const name = text(body.name, REMOVAL_LIMITS.name)
  const email = text(body.email, REMOVAL_LIMITS.email).toLowerCase()
  const links = text(body.links, REMOVAL_LIMITS.links)
  const details = text(body.details, REMOVAL_LIMITS.details)
  const reason = REMOVAL_REASONS.find((option) => option.id === body.reason)?.id
  if (name.length < 2) return { error: "Escreva o seu nome." }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { error: "Esse e-mail não parece válido." }
  if (links.length < 4) return { error: "Cole o link ou o código (FIG-…) da figurinha." }
  if (!reason) return { error: "Escolha o motivo." }
  if (details.length < 10) return { error: "Conte em poucas palavras o que tem de errado." }
  if (body.truthful !== true) return { error: "Confirme que as informações são verdadeiras." }
  return { request: { name, email, links, reason, details } }
}
