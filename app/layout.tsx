import type { Metadata, Viewport } from "next"
import { Figtree } from "next/font/google"
import { OldFeedLinks } from "@/components/home/old-feed-links"
import { InviteLinks } from "@/components/invite/invite-links"
import { AdsenseLoader } from "@/components/ads/adsense-loader"
import { AnalyticsIdentify } from "@/components/analytics/identify"
import { publicConfig } from "@/lib/public-config"
import { QuotaConfig } from "@/components/credits/quota-config"
import { WhatsappConfirmBanner } from "@/components/account/whatsapp-confirm-banner"
import { WhatsappConfirmPrompt } from "@/components/account/whatsapp-confirm-prompt"
import { CookieConsentLoader } from "@/components/consent/cookie-consent-loader"
import { InstallPrompt } from "@/components/install/install-prompt"
import { HideOnLanding, MainShell, PageShell } from "@/components/layout/landing-chrome"
import { BottomNav } from "@/components/layout/bottom-nav"
import { FloatingActions } from "@/components/layout/floating-actions"
import { SiteFooter } from "@/components/layout/site-footer"
import { SiteHeader } from "@/components/layout/site-header"
import { AppUpdate } from "@/components/pwa/app-update"
import { BotBackNotice } from "@/components/pwa/bot-back-notice"
import { BotNotice } from "@/components/pwa/bot-notice"
import { LowBalance } from "@/components/pwa/low-balance"
import { PendingPixWatcher } from "@/components/pwa/pending-pix"
import { PublishQueue } from "@/components/pwa/publish-queue"
import { ServiceWorker } from "@/components/pwa/service-worker"
import { Toaster } from "@/components/ui/sonner"
import { ADS_ENABLED, ADSENSE_CLIENT } from "@/lib/ads"
import { BRAND_NAME } from "@/lib/brand"
import { EARLY_FLAGS_SCRIPT } from "@/lib/early-flags"
import { INSTALL_CAPTURE_SCRIPT } from "@/lib/install"
import { GOOGLE_SITE_VERIFICATION, SITE_URL } from "@/lib/site-url"
import { STARTUP_IMAGES } from "@/lib/splash"
import "./globals.css"

const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
})

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: BRAND_NAME,
    template: "%s",
  },
  description: "Vídeo do celular ou link do TikTok e do Instagram vira figurinha com som, entregue no seu WhatsApp.",
  applicationName: BRAND_NAME,
  appleWebApp: { capable: true, title: "Figurinhas", statusBarStyle: "default", startupImage: STARTUP_IMAGES },
  openGraph: { siteName: BRAND_NAME, locale: "pt_BR", type: "website" },
  // Propriedade do site no Google Search Console (meta google-site-verification).
  verification: { google: GOOGLE_SITE_VERIFICATION },
  // Verificação do site no AdSense. Só a meta tag, sem cookie: o script entra com o aceite, ver AdsenseLoader.
  other: { "google-adsense-account": ADSENSE_CLIENT },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FCF5EB",
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { envios, planos } = await publicConfig()
  return (
    <html lang="pt-BR" data-theme="light" suppressHydrationWarning className={`${figtree.variable} h-full antialiased`}>
      {/* No <head>, e não no <body>: o PostHog insere os scripts dele antes do primeiro `body > script`,
          o que desalinha a hidratação deste script se ele estiver no body. */}
      <head>
        <script dangerouslySetInnerHTML={{ __html: INSTALL_CAPTURE_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: EARLY_FLAGS_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col bg-[#111B21] text-foreground">
        {/* Antes de tudo: os botões do bot e o editor leem a cota sem conta no próprio render. */}
        <QuotaConfig guestPerDay={envios.semConta} accountPerDay={envios.comConta} planos={planos} />
        {/* Conteúdo creme com cantos de baixo arredondados sobre o rodapé escuro, como no site do WhatsApp. */}
        <PageShell>
          <HideOnLanding>
            <SiteHeader />
          </HideOnLanding>
          <BotNotice />
          <BotBackNotice />
          <WhatsappConfirmBanner />
          <LowBalance />
          <MainShell>{children}</MainShell>
        </PageShell>
        <HideOnLanding>
          <SiteFooter />
        </HideOnLanding>
        <FloatingActions />
        <HideOnLanding>
          <BottomNav />
        </HideOnLanding>
        <CookieConsentLoader />
        {ADS_ENABLED ? <AdsenseLoader client={ADSENSE_CLIENT} /> : null}
        <InstallPrompt />
        <WhatsappConfirmPrompt />
        <ServiceWorker />
        <AnalyticsIdentify freePerDay={envios.comConta} guestFreePerDay={envios.semConta} />
        {/* Links antigos da home (/#figurinha-…, /#feed). O # sobrevive ao redirect de / para /criar. */}
        <OldFeedLinks />
        <InviteLinks />
        <PublishQueue />
        <PendingPixWatcher />
        <AppUpdate />
        <Toaster position="top-center" />
      </body>
    </html>
  )
}
