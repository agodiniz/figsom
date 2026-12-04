"use client"

import { usePathname } from "next/navigation"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { CircleAlertIcon } from "@/components/icons/custom"

/**
 * Faixa abaixo do topo enquanto parte das figurinhas está fora do ar: a loja do Vercel Blob foi suspensa pela cota
 * do plano Hobby, e as que ainda estão lá (as enviadas pelo app antes da mudança para o Cloudflare R2) só migram
 * quando ela voltar (tools/coletor-figurinhas/migrar-r2.mjs). Para tirar, troque para false.
 */
const MEDIA_DOWN = true

export function MediaNotice() {
  const pathname = usePathname()
  if (!MEDIA_DOWN || pathname === "/entrar" || pathname === "/cadastro") return null
  return (
    <div
      role="status"
      data-testid="media-notice"
      className="border-b border-[#8a5a00]/15 bg-[#FFF3D6] text-[#5c3d00]"
    >
      <div className="mx-auto flex max-w-6xl items-start gap-2.5 px-4 py-3 text-sm leading-relaxed">
        <AnimatedIcon icon={CircleAlertIcon} size={18} className="mt-0.5 shrink-0" />
        <p>
          <strong>Algumas figurinhas antigas ainda não carregam.</strong> Já estamos trabalhando nisso. Criar, publicar
          e baixar figurinhas novas já funciona normalmente.
        </p>
      </div>
    </div>
  )
}
