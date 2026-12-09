import type { StickerCreator } from "@/lib/profiles"
import type { Reaction } from "@/lib/reactions"

export type Sticker = {
  id: string
  title: string | null
  thumbnailUrl: string
  videoUrl: string
  whatsappUrl: string
  /** Cópia com selo do MP4 do WhatsApp, para quem está sem crédito (lib/mp4-seal.ts). Só nas feitas com a chave ligada. */
  sealedUrl?: string
  duration: number
  createdAt: string
  category: string | null
  isPrivate: boolean
  /** Saiu do ar por denúncia. Só o dono vê (em "Minhas figurinhas"). */
  isHidden?: boolean
  /** Chave anônima do criador (hash do id da conta, lib/analytics-server.ts authorKey), para o `autor_id` dos eventos. Null sem dono. */
  author?: string | null
  /** Quem fez, quando a conta tem perfil público (lib/profiles.ts). Sem perfil: null (continua anônima). */
  creator?: StickerCreator | null
  /** Feita pela conta de quem vê (em "Minhas figurinhas"): sem "Denunciar". */
  isMine?: boolean
  /** Quantas vezes foi mandada pelo nosso WhatsApp (o bot guarda 6 meses). Só no feed público. */
  sendCount?: number
  /** Total de reações. Só no feed público. */
  reactionCount?: number
  /** As reações mais usadas, da mais para a menos (até 3). */
  topReactions?: Reaction[]
  /** A reação da conta de quem pede; null sem reação ou sem conta. */
  myReaction?: Reaction | null
  /** Comentários no ar, com as respostas. Só no feed público. */
  commentCount?: number
  /** O comentário que aparece embaixo do vídeo: o com mais reações ou, empatado, o mais novo. */
  commentPreview?: { author: string; body: string } | null
}

export type GalleryFilters = {
  search: string | null
  category: string | null
  /** Cursor opaco devolvido em `nextCursor` da página anterior. */
  cursor?: string | null
  /** Hashtag do Explorar, já normalizada (lib/tags.ts normalizeTag): a categoria dela ou a #palavra no nome. */
  tag?: string | null
  /** Link do vídeo de origem, já normalizado (normalizeLink). */
  sourceLink?: string | null
  /** Começo do id das figurinhas já vistas (cookie de seen-stickers): vão para o fim do feed. */
  seen?: string[]
  /** Conta de quem pede: as vistas em qualquer aparelho também vão para o fim, e os gostos dela vêm antes. */
  userId?: string | null
  /** Onde aparece, sem filtro: o mosaico do Explorar ordena diferente do feed (lib/feed-ranking.ts RankMode). */
  surface?: "explorar"
}

export type GalleryResult = {
  stickers: Sticker[]
  databaseConfigured: boolean
  error: string | null
  /** Cursor para a próxima página; null quando acabou. */
  nextCursor: string | null
}

/** Aceita reações e comentários: pública e no ar (o servidor recusa as outras). */
export function isSocialSticker(sticker: Pick<Sticker, "isPrivate" | "isHidden">) {
  return !sticker.isPrivate && !sticker.isHidden
}
