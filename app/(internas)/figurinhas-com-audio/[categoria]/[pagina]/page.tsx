import type { Metadata } from "next"
import { Suspense } from "react"
import { notFound, permanentRedirect } from "next/navigation"
import { CategoryPageContent } from "@/components/seo/category-page"
import { isCategory } from "@/lib/categories"
import { CATEGORY_COPY, categoryPagePath, categoryPath } from "@/lib/seo"

// Página 2 em diante de uma categoria: renderiza na hora do pedido, com a grade guardada por uma hora.
export const instant = false

type Props = PageProps<"/figurinhas-com-audio/[categoria]/[pagina]">

/** Número da página: inteiro a partir de 1, sem zeros à esquerda. */
function pageNumber(value: string) {
  return /^[1-9][0-9]{0,3}$/.test(value) ? Number(value) : null
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { categoria, pagina } = await params
  const number = pageNumber(pagina)
  if (!isCategory(categoria) || !number) return { title: "Página não encontrada", robots: { index: false } }
  const copy = CATEGORY_COPY[categoria]
  return {
    title: `${copy.heading} para WhatsApp · Página ${number}`,
    description: copy.intro,
    alternates: { canonical: categoryPagePath(categoria, number) },
  }
}

export default function CategoryNumberedPage({ params }: Props) {
  return (
    <Suspense fallback={<div className="py-6" aria-busy="true" />}>
      <NumberedPage params={params} />
    </Suspense>
  )
}

async function NumberedPage({ params }: { params: Props["params"] }) {
  const { categoria, pagina } = await params
  const number = pageNumber(pagina)
  if (!isCategory(categoria) || !number) notFound()
  if (number === 1) permanentRedirect(categoryPath(categoria))
  return <CategoryPageContent categoria={categoria} pagina={number} />
}
