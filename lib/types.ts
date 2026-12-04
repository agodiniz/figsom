export type Sticker = {
  id: string
  title: string | null
  thumbnailUrl: string
  videoUrl: string
  whatsappUrl: string
  duration: number
  createdAt: string
  category: string | null
  isPrivate: boolean
  /** Saiu do ar por denúncia. Só o dono vê (em "Minhas figurinhas"). */
  isHidden?: boolean
  /** Quantas vezes foi mandada pelo nosso WhatsApp (o bot guarda 6 meses). Só no feed público. */
  sendCount?: number
}

export type GalleryFilters = {
  search: string | null
  category: string | null
  /** Cursor opaco devolvido em `nextCursor` da página anterior. */
  cursor?: string | null
  /** Link do vídeo de origem, já normalizado (normalizeLink). */
  sourceLink?: string | null
  /** Começo do id das figurinhas já vistas (cookie de seen-stickers): vão para o fim do feed. */
  seen?: string[]
}

export type GalleryResult = {
  stickers: Sticker[]
  databaseConfigured: boolean
  error: string | null
  /** Cursor para a próxima página; null quando acabou. */
  nextCursor: string | null
}
