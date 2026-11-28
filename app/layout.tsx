import dynamic from "next/dynamic"
import type { Metadata, Viewport } from "next"
import { Geist } from "next/font/google"
import { SiteFooter } from "@/components/layout/site-footer"
import { SiteHeader } from "@/components/layout/site-header"
import { Toaster } from "@/components/ui/sonner"
import "./globals.css"

const CookieConsent = dynamic(
  () => import("@/components/consent/cookie-consent").then((mod) => mod.CookieConsent),
  { ssr: false },
)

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
        <CookieConsent />
        <Toaster position="top-center" />
      </body>
    </html>
  )
}
