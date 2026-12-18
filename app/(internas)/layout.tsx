import type { ReactNode } from "react"
import { BackHome } from "@/components/layout/back-home"
import { HideOnLanding } from "@/components/layout/landing-chrome"

/**
 * Páginas que não são a home ganham o "Voltar ao início" no topo. Quem decide é a pasta, não o usePathname (menos a landing de Natal, que tem menu próprio): assim
 * servidor e navegador montam sempre o mesmo HTML. Uma cópia da home gerada com o botão quebrava a hidratação e
 * travava a página.
 */
export default function InternalLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <HideOnLanding>
        <BackHome />
      </HideOnLanding>
      {children}
    </>
  )
}
