import Link from "next/link"
import { Logo } from "@/components/brand/logo"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { DollarSignIcon } from "@/components/icons/custom"
import { InstallButton } from "@/components/install/install-button"
import { CategoryLinks } from "@/components/seo/category-links"
import { Button } from "@/components/ui/button"
import { ADS_ENABLED } from "@/lib/ads"
import { planHref } from "@/lib/plan-options"

export function SiteFooter() {
  return (
    <footer className="bg-[#111B21] text-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 pt-10 pb-28 in-[body:has([data-export-bar])]:pb-52 lg:pb-10 lg:in-[body:has([data-export-bar])]:pb-10">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-md">
            <div className="flex items-center gap-2">
              <Logo className="size-8" />
              <p className="text-lg font-bold tracking-tight">
                Figurinhas <span className="text-[#25D366]">com áudio</span>
              </p>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-white/75">
              Seu vídeo vira figurinha com áudio e chega pelo WhatsApp. O original não fica salvo, só a figurinha final, que vai para o feed ou fica privada.
            </p>
          </div>
          <Button
            asChild
            className="h-12 w-full bg-[#25D366] px-5 text-[#111B21] hover:bg-[#1ebe5d] sm:h-11 sm:w-auto sm:self-start"
          >
            <Link href={planHref("perfil")}>
              <AnimatedIcon icon={DollarSignIcon} size={18} />
              Plano Ilimitado
            </Link>
          </Button>
          {ADS_ENABLED ? (
            <Link href={planHref("anuncio")} className="text-sm underline underline-offset-4 opacity-70">
              Remover anúncios
            </Link>
          ) : null}
        </div>
        <nav aria-labelledby="rodape-temas" className="border-t border-white/15 pt-5">
          <p id="rodape-temas" className="mb-3 text-sm font-semibold">
            <Link href="/figurinhas-com-audio" className="underline-offset-4 hover:underline">
              Figurinhas com áudio por tema
            </Link>
          </p>
          <CategoryLinks tone="dark" />
        </nav>
        <nav className="flex flex-col gap-2 border-t border-white/15 pt-5 sm:flex-row sm:flex-wrap sm:gap-x-6">
          <Link href="/termos" className="text-sm font-medium text-white underline-offset-4 hover:underline">
            Termos de Uso
          </Link>
          <Link href="/privacidade" className="text-sm font-medium text-white underline-offset-4 hover:underline">
            Política de Privacidade
          </Link>
          <Link href="/cookies" className="text-sm font-medium text-white underline-offset-4 hover:underline">
            Preferências de cookies
          </Link>
          <Link href="/remocao" className="text-sm font-medium text-white underline-offset-4 hover:underline">
            Pedir remoção de conteúdo
          </Link>
          <InstallButton />
        </nav>
        <p className="text-xs leading-relaxed text-white/60">
          Figurinhas com áudio é um projeto independente. Não é afiliado, patrocinado nem endossado pelo WhatsApp ou
          pela Meta. WhatsApp é marca registrada da WhatsApp LLC.
        </p>
      </div>
    </footer>
  )
}
