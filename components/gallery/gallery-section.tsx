import { GalleryGrid } from "@/components/gallery/gallery-grid"
import { GalleryMessage } from "@/components/gallery/gallery-state"
import { listStickers } from "@/lib/stickers"

export async function GallerySection() {
  const result = await listStickers()
  if (result.error) {
    return (
      <GalleryMessage
        title="A galeria não carregou."
        body="Tenta atualizar a página. Se o banco acabou de ser ligado, confere se a tabela stickers existe."
      />
    )
  }
  if (!result.databaseConfigured) {
    return (
      <GalleryMessage
        title="A galeria ainda não está ligada a um banco."
        body="Dá para criar e baixar sua figurinha do mesmo jeito. A publicação entra no ar quando o Neon estiver configurado."
        action
      />
    )
  }
  if (result.stickers.length === 0) {
    return (
      <GalleryMessage
        title="Nenhuma figurinha por aqui ainda."
        body="Quando alguém publicar, ela aparece neste grid. Quer ser a primeira?"
        action
      />
    )
  }
  return <GalleryGrid stickers={result.stickers} />
}
