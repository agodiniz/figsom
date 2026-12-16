import type { Metadata } from "next"
import { connection } from "next/server"
import { Suspense } from "react"
import { CardBuilder } from "@/components/natal/card-builder"
import { PaleTrees } from "@/components/natal/decor"
import { DEFAULT_PRICES } from "@/lib/card-rules"
import { cardConfig } from "@/lib/cards"
import { botNumber } from "@/lib/whatsapp-bot"

export const instant = false

export const metadata: Metadata = {
  title: "Montar cartão de Natal · Figurinhas com áudio",
  robots: { index: false },
}

export default function MontarPage() {
  return (
    <div className="relative mx-auto min-h-[75dvh] max-w-[480px] py-4">
      <PaleTrees />
      <div className="relative">
        <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-[2rem] bg-[#111B21]/8" />}>
          <Builder />
        </Suspense>
      </div>
    </div>
  )
}

async function Builder() {
  await connection()
  // Sem banco, a tela abre com os preços padrão; o servidor cobra sempre o da configuração.
  const prices = await cardConfig().then(
    (config) => config.prices,
    () => DEFAULT_PRICES,
  )
  return <CardBuilder prices={prices} botNumber={botNumber()} />
}
