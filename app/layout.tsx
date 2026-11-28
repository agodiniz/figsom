import type { Metadata, Viewport } from "next"
import { Geist } from "next/font/google"
import { CookieConsentLoader } from "@/components/consent/cookie-consent-loader"
import { SiteFooter } from "@/components/layout/site-footer"
import { SiteHeader } from "@/components/layout/site-header"
import { Toaster } from "@/components/ui/sonner"
import "./globals.css"

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
})

export const metadata: Metadata = {
  title: {
    default: "FigSom",
    template: "%s",
  },
  description: "Seu vídeo vira figurinha com som.",
  applicationName: "FigSom",
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FAFAFA",
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${geistSans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-[#FAFAFA] text-[#111B21]">
        <SiteHeader />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4">{children}</main>
        <SiteFooter />
        <CookieConsentLoader />
        <Toaster position="top-center" />
      </body>
    </html>
  )
}
