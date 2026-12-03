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
}

export type GalleryFilters = {
  search: string | null
  category: string | null
  /** Cursor opaco devolvido em `nextCursor` da página anterior. */
  cursor?: string | null
}

export type GalleryResult = {
  stickers: Sticker[]
  databaseConfigured: boolean
  error: string | null
  /** Cursor para a próxima página; null quando acabou. */
  nextCursor: string | null
}
