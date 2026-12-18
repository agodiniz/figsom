import NotFound from "@/app/not-found"
import { PaleTrees } from "@/components/natal/decor"

/** Link de cartão que não existe (pen.dev, "R6"): a página de erro do site, com os pinheiros no rodapé. */
export default function CardNotFound() {
  return (
    <div className="relative min-h-[70dvh]">
      <PaleTrees />
      <div className="relative">
        <NotFound />
      </div>
    </div>
  )
}
