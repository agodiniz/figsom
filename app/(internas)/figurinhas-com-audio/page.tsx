import type { Metadata } from "next"
import Link from "next/link"
import { CategoryLinks } from "@/components/seo/category-links"

export const metadata: Metadata = {
  title: "Figurinhas com áudio para WhatsApp por tema · Figurinhas com áudio",
  description:
    "Figurinhas com som para WhatsApp separadas por tema: memes, reações, bom dia, amor, futebol, música, filmes, desenhos e animais.",
  alternates: { canonical: "/figurinhas-com-audio" },
}

/** Índice das páginas de categoria. */
export default function CategoriesPage() {
  return (
    <div className="py-6">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Figurinhas com áudio para WhatsApp</h1>
      <p className="mt-2 max-w-2xl text-[#111B21]/75">
        Figurinhas com som de verdade: o áudio toca junto com o vídeo no WhatsApp. Escolha um tema, ouça e receba
        grátis no seu número.
      </p>
      <div className="mt-6">
        <CategoryLinks />
      </div>
      <p className="mt-8 text-sm text-[#111B21]/75">
        Não achou a que queria?{" "}
        <Link href="/criar" className="font-semibold text-[#008069] underline-offset-4 hover:underline">
          Crie a sua figurinha com áudio
        </Link>{" "}
        a partir de um vídeo do celular ou de um link do TikTok ou do Instagram.
      </p>
    </div>
  )
}
