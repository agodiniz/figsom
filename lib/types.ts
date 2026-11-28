export type Sticker = {
  id: string
  title: string | null
  thumbnailUrl: string
  videoUrl: string
  whatsappUrl: string
  duration: number
  createdAt: string
  category: string | null
}

export type GalleryFilters = {
  search: string | null
  category: string | null
}

export type GalleryResult = {
  stickers: Sticker[]
  databaseConfigured: boolean
  error: string | null
}
