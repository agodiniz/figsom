import { Logo } from "@/components/brand/logo"
import { cn } from "@/lib/utils"

/**
 * Capa genérica de quando a capa da figurinha não abre (ex.: arquivo fora do ar): fundo claro com a logo no meio,
 * como o lugar vazio do mockup da home. Ocupa o pai; posicione com className.
 */
export function CoverFallback({ className, logoClassName }: { className?: string; logoClassName?: string }) {
  return (
    <div aria-hidden="true" data-testid="cover-fallback" className={cn("grid place-items-center bg-white", className)}>
      <Logo className={cn("size-14", logoClassName)} />
    </div>
  )
}
