import Link from "next/link"
import { CookiePreferencesButton } from "@/components/consent/cookie-consent"
import { DonationButton } from "@/components/donate/donation-dialog"

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-black/5">
      <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-md">
            <p className="text-sm font-semibold">FigSom</p>
            <p className="mt-1 text-sm leading-relaxed text-[#111B21]/70">
              Seu vídeo vira figurinha com som. O original não fica salvo — só a figurinha final, se você publicar.
            </p>
          </div>
          <DonationButton appearance="quiet" />
        </div>
        <nav className="flex flex-col gap-2 border-t border-black/5 pt-4 sm:flex-row sm:flex-wrap sm:gap-x-5">
          <Link href="/termos" className="text-sm font-medium text-[#128C7E] underline-offset-4 hover:underline">
            Termos de Uso
          </Link>
          <Link href="/privacidade" className="text-sm font-medium text-[#128C7E] underline-offset-4 hover:underline">
            Política de Privacidade
          </Link>
          <CookiePreferencesButton />
        </nav>
      </div>
    </footer>
  )
}
