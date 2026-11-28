export type Sticker = {
  id: string
  title: string | null
  thumbnailUrl: string
  videoUrl: string
  whatsappUrl: string
  duration: number
  createdAt: string
}

export type GalleryResult = {
  stickers: Sticker[]
  databaseConfigured: boolean
  error: string | null
}
