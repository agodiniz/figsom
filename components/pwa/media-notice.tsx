"use client"

import { usePathname } from "next/navigation"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { CircleAlertIcon } from "@/components/icons/custom"

/**
 * Faixa abaixo do topo enquanto os arquivos das figurinhas estão fora do ar: a loja do Vercel Blob foi suspensa
 * pela cota do plano Hobby e responde 403 a tudo até a migração para o Cloudflare R2. Para tirar, troque para false.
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
          <strong>Os vídeos e as capas das figurinhas não estão carregando.</strong> Já estamos trabalhando nisso. Por
          enquanto também não dá para publicar figurinhas novas, mas você pode criar e baixar a sua normalmente.
        </p>
      </div>
    </div>
  )
}
