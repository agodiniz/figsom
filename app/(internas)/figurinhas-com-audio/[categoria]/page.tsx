import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { CategoryPageContent } from "@/components/seo/category-page"
import { isCategory } from "@/lib/categories"
import { CATEGORY_COPY, categoryPath, INDEXABLE_CATEGORIES } from "@/lib/seo"

export function generateStaticParams() {
  return INDEXABLE_CATEGORIES.map((categoria) => ({ categoria }))
}

export async function generateMetadata({ params }: PageProps<"/figurinhas-com-audio/[categoria]">): Promise<Metadata> {
  const { categoria } = await params
  if (!isCategory(categoria)) return { title: "Categoria não encontrada · Figurinhas com áudio", robots: { index: false } }
  const copy = CATEGORY_COPY[categoria]
  return {
    title: `${copy.heading} para WhatsApp · Figurinhas com áudio`,
    description: copy.intro,
    alternates: { canonical: categoryPath(categoria) },
    openGraph: { title: copy.heading, description: copy.intro },
  }
}

export default async function CategoryPage({ params }: PageProps<"/figurinhas-com-audio/[categoria]">) {
  const { categoria } = await params
  if (!isCategory(categoria)) notFound()
  return <CategoryPageContent categoria={categoria} pagina={1} />
}
