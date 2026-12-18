import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { connection } from "next/server"
import { Suspense } from "react"
import { CardView } from "@/components/natal/card-view"
import { CARD_CODE } from "@/lib/card-rules"
import { publicCard } from "@/lib/cards"
import { botNumber } from "@/lib/whatsapp-bot"

// O cartão é lido na hora: pagamento e estorno valem no pedido seguinte.
export const instant = false

// Privado: só quem tem o link. Fora do Google, e a prévia do link não mostra o conteúdo.
export const metadata: Metadata = {
  title: "Você recebeu um cartão de Natal 🎄",
  robots: { index: false, follow: false },
  openGraph: { title: "Você recebeu um cartão de Natal 🎄", description: "Abra com o som ligado." },
}

export default function CardPage({ params }: PageProps<"/c/[code]">) {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#103928]">
      <Suspense fallback={null}>
        <Card params={params} />
      </Suspense>
    </div>
  )
}

async function Card({ params }: { params: PageProps<"/c/[code]">["params"] }) {
  await connection()
  const code = (await params).code.toUpperCase()
  const card = CARD_CODE.test(code) ? await publicCard(code) : null
  if (!card) notFound()
  return <CardView card={card} botNumber={botNumber()} />
}
