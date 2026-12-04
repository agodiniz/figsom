/**
 * Reações às figurinhas, como no LinkedIn: um toque reage com a padrão (toque duplo no modo Assistir também);
 * segurar o botão abre as outras. O mesmo CHECK de sql/025_sticker_reactions.sql. Sem dependências de servidor.
 * Ícones em components/icons/reactions.tsx, brancos sobre `color`. `taste`: conta como gosto da conta pela categoria (lib/stickers.ts, favoriteCategories). Triste e raiva não.
 */
export const REACTIONS = [
  { id: "amei", label: "Amei", color: "#F25C7A", taste: true },
  { id: "kkkk", label: "Divertido", color: "#45C4D6", taste: true },
  { id: "brabo", label: "Top", color: "#F5A524", taste: true },
  { id: "uau", label: "Uau", color: "#9B7BE0", taste: true },
  { id: "triste", label: "Triste", color: "#5B8DEF", taste: false },
  { id: "raiva", label: "Raiva", color: "#E2553B", taste: false },
] as const

export type Reaction = (typeof REACTIONS)[number]["id"]

export const DEFAULT_REACTION: Reaction = "amei"

/** Quantos tipos de reação aparecem empilhados ao lado do total (os mais usados). */
export const TOP_REACTIONS = 3

export function isReaction(value: unknown): value is Reaction {
  return REACTIONS.some((reaction) => reaction.id === value)
}

export function reactionInfo(id: Reaction) {
  return REACTIONS.find((reaction) => reaction.id === id) ?? REACTIONS[0]
}

/** Reações que contam como gosto, para o SQL. */
export const TASTE_REACTIONS: Reaction[] = REACTIONS.filter((reaction) => reaction.taste).map((reaction) => reaction.id)

/** Lista do banco (text[]) para a lista de reações conhecidas, sem repetir e na ordem de lá. */
export function parseReactionList(value: unknown): Reaction[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter(isReaction))].slice(0, TOP_REACTIONS)
}
